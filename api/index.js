import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
// src/server/auth.ts
var SESSION_COOKIE = "vn_session";
var SESSION_MS = 2592e6;
var USERNAME_RE = /^[a-z0-9_]{3,20}$/;
var KEY_LEN = 32;
function derive(password, salt) {
	return new Promise((resolve, reject) => {
		scrypt(password, salt, KEY_LEN, (err, key) => err ? reject(err) : resolve(key));
	});
}
/** Băm mật khẩu có muối. Dạng lưu: `scrypt$<muối base64>$<băm base64>`. */
async function hashPassword(password) {
	const salt = randomBytes(16);
	const key = await derive(password, salt);
	return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}
async function verifyPassword(password, stored) {
	const parts = stored.split("$");
	if (parts.length !== 3 || parts[0] !== "scrypt") return false;
	const salt = Buffer.from(parts[1], "base64");
	const expected = Buffer.from(parts[2], "base64");
	if (expected.length !== KEY_LEN) return false;
	return timingSafeEqual(await derive(password, salt), expected);
}
/** Máy chủ chỉ lưu bản băm của mã phiên. */
function hashToken(token) {
	return createHash("sha256").update(token).digest("hex");
}
/** Tên đăng nhập hợp lệ ở dạng chữ thường, hoặc null. */
function normalizeUsername(raw) {
	if (typeof raw !== "string") return null;
	const name = raw.trim().toLowerCase();
	return USERNAME_RE.test(name) ? name : null;
}
function isValidPassword(raw) {
	return typeof raw === "string" && raw.length >= 8 && raw.length <= 72;
}
/** Ngày theo giờ Việt Nam (UTC+7), dạng 'YYYY-MM-DD'. */
function vnDay(now) {
	return new Date(now + 252e5).toISOString().slice(0, 10);
}
function sessionCookie(token, secure) {
	return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1e3}${secure ? "; Secure" : ""}`;
}
function clearSessionCookie(secure) {
	return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? "; Secure" : ""}`;
}
function readSessionToken(cookieHeader) {
	if (!cookieHeader) return null;
	for (const part of cookieHeader.split(";")) {
		const eq = part.indexOf("=");
		if (eq > 0 && part.slice(0, eq).trim() === "vn_session") return part.slice(eq + 1).trim() || null;
	}
	return null;
}
// src/server/http.ts
var HttpError = class extends Error {
	status;
	code;
	constructor(status, code) {
		super(code);
		this.status = status;
		this.code = code;
	}
};
/** Trả JSON, luôn kèm giờ máy chủ. */
function json(ctx, body, init = {}) {
	const headers = new Headers(init.headers);
	headers.set("content-type", "application/json; charset=utf-8");
	headers.set("cache-control", "no-store");
	return new Response(JSON.stringify({
		...body,
		now: ctx.now
	}), {
		status: init.status ?? 200,
		headers
	});
}
/** Đọc thân JSON là một object; sai dạng thì 400 bad_request. */
async function readJson(ctx) {
	if (!(ctx.req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) throw new HttpError(400, "bad_request");
	let value;
	try {
		value = JSON.parse(await ctx.req.text());
	} catch {
		throw new HttpError(400, "bad_request");
	}
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw new HttpError(400, "bad_request");
	return value;
}
function requireUser(ctx) {
	if (!ctx.user) throw new HttpError(401, "unauthenticated");
	return ctx.user;
}
/** So đường dẫn với mẫu; trả các tham số `:ten`, hoặc null nếu không khớp. */
function matchPath(pattern, path) {
	const want = pattern.split("/");
	const got = path.split("/");
	if (want.length !== got.length) return null;
	const params = {};
	for (let i = 0; i < want.length; i++) {
		const w = want[i];
		const g = got[i];
		if (w.startsWith(":")) {
			if (g === "") return null;
			try {
				params[w.slice(1)] = decodeURIComponent(g);
			} catch {
				return null;
			}
		} else if (w !== g) return null;
	}
	return params;
}
// src/rules/data.ts
var MIN = 6e4;
var HOUR = 60 * MIN;
var CROPS = [
	{
		id: "cai_trang",
		name: "Cải trắng",
		level: 1,
		seedPrice: 10,
		growMs: 1 * MIN,
		baseYield: 8,
		sellPrice: 3,
		xp: 2
	},
	{
		id: "ca_rot",
		name: "Cà rốt",
		level: 1,
		seedPrice: 25,
		growMs: 5 * MIN,
		baseYield: 10,
		sellPrice: 6,
		xp: 5
	},
	{
		id: "ngo",
		name: "Ngô",
		level: 2,
		seedPrice: 60,
		growMs: 15 * MIN,
		baseYield: 12,
		sellPrice: 12,
		xp: 10
	},
	{
		id: "khoai_tay",
		name: "Khoai tây",
		level: 3,
		seedPrice: 120,
		growMs: 30 * MIN,
		baseYield: 14,
		sellPrice: 20,
		xp: 18
	},
	{
		id: "ca_chua",
		name: "Cà chua",
		level: 5,
		seedPrice: 250,
		growMs: 1 * HOUR,
		baseYield: 16,
		sellPrice: 35,
		xp: 30
	},
	{
		id: "dau_tay",
		name: "Dâu tây",
		level: 7,
		seedPrice: 500,
		growMs: 2 * HOUR,
		baseYield: 18,
		sellPrice: 60,
		xp: 50
	},
	{
		id: "bi_ngo",
		name: "Bí ngô",
		level: 9,
		seedPrice: 900,
		growMs: 4 * HOUR,
		baseYield: 20,
		sellPrice: 95,
		xp: 80
	},
	{
		id: "dua_hau",
		name: "Dưa hấu",
		level: 12,
		seedPrice: 1600,
		growMs: 8 * HOUR,
		baseYield: 22,
		sellPrice: 150,
		xp: 130
	}
];
var CROP_BY_ID = new Map(CROPS.map((c) => [c.id, c]));
function cropDef(id) {
	return CROP_BY_ID.get(id);
}
/** Tổng kinh nghiệm cần có để đạt một cấp. */
function xpForLevel(level) {
	return 25 * (level - 1) * level;
}
function levelForXp(xp) {
	let level = 1;
	while (xpForLevel(level + 1) <= xp) level++;
	return level;
}
function plotUnlockLevel(plot) {
	return plot < 6 ? 1 : 2 + Math.floor((plot - 6) / 3);
}
function plotUnlockCost(plot) {
	return plot < 6 ? 0 : 50 * (plot - 5) * (plot - 4);
}
// src/rules/rng.ts
/** Bộ sinh số ngẫu nhiên tái lập được: cùng seed luôn ra cùng dãy số trong [0, 1). */
function mulberry32(seed) {
	let a = seed >>> 0;
	return () => {
		a = a + 0x6d2b79f5 >>> 0;
		let t = a;
		t = Math.imul(t ^ t >>> 15, t | 1);
		t ^= t + Math.imul(t ^ t >>> 7, t | 61);
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
// src/rules/incidents.ts
var KINDS = [
	"dry",
	"pest",
	"weed"
];
/**
* Lịch sự cố của một vụ, tính từ số ngẫu nhiên lưu lúc gieo.
* Thuật toán cố định: máy chủ phải tính ra đúng lịch này từ cùng một seed,
* nên không được đổi thứ tự hay số lần gọi bộ sinh số.
*/
function incidentSchedule(seed) {
	const r = mulberry32(seed);
	const out = [];
	for (const kind of KINDS) {
		const present = r() < .5;
		const at = .1 + .8 * r();
		if (present) out.push({
			kind,
			atFraction: at
		});
	}
	return out;
}
// src/rules/view.ts
/** Nhìn một ô đất tại thời điểm `now` (mili giây từ 1970). */
function plotView(plot, now) {
	if (plot.kind !== "planted") return {
		status: plot.kind,
		activeIncidents: [],
		missedIncidents: 0
	};
	const { cropId, plantedAt, seed, handled } = plot.planting;
	const pending = incidentSchedule(seed).filter((i) => !handled.includes(i.kind));
	const growMs = cropDef(cropId).growMs;
	const elapsed = Math.max(0, now - plantedAt);
	const remainingMs = Math.max(0, growMs - elapsed);
	if (remainingMs === 0) return {
		status: "ripe",
		cropId,
		stage: 3,
		remainingMs: 0,
		activeIncidents: [],
		missedIncidents: pending.length
	};
	const f = elapsed / growMs;
	return {
		status: "growing",
		cropId,
		stage: f < 1 / 3 ? 0 : f < 2 / 3 ? 1 : 2,
		remainingMs,
		activeIncidents: pending.filter((i) => elapsed >= i.atFraction * growMs).map((i) => i.kind),
		missedIncidents: 0
	};
}
// src/rules/commands.ts
function newFarm(playerName) {
	const plots = [];
	for (let i = 0; i < 36; i++) plots.push({ kind: i < 6 ? "wild" : "locked" });
	return {
		version: 2,
		playerName,
		gold: 500,
		xp: 0,
		plots,
		seeds: {},
		produce: {}
	};
}
var reject = (reason) => ({
	ok: false,
	reason
});
function isPlotIndex(plot) {
	return Number.isInteger(plot) && plot >= 0 && plot < 36;
}
function isQuantity(qty) {
	return Number.isInteger(qty) && qty >= 1 && qty <= 9999;
}
/** Vàng không bao giờ vượt quá số nguyên an toàn. */
function addGold(gold, delta) {
	return Math.min(Number.MAX_SAFE_INTEGER, gold + delta);
}
/** Tên hợp lệ sau khi cắt khoảng trắng, hoặc null nếu không dùng được. */
function normalizeName(name) {
	if (typeof name !== "string") return null;
	const trimmed = name.trim();
	return trimmed.length >= 1 && trimmed.length <= 16 ? trimmed : null;
}
function setPlot(state, plot, value) {
	const plots = state.plots.slice();
	plots[plot] = value;
	return {
		...state,
		plots
	};
}
/** Sản lượng sau khi trừ các sự cố bị bỏ lỡ; không bao giờ dưới 1. */
function yieldFor(baseYield, missed) {
	return Math.max(1, Math.floor(baseYield * (100 - 15 * missed) / 100));
}
/** Cộng kinh nghiệm và sinh sự kiện xp, cùng sự kiện lên cấp nếu vượt ngưỡng. */
function gainXp(state, amount, events) {
	const before = levelForXp(state.xp);
	const next = {
		...state,
		xp: state.xp + amount
	};
	events.push({
		type: "xp",
		amount
	});
	const after = levelForXp(next.xp);
	if (after > before) {
		const unlockedCrops = CROPS.filter((c) => c.level > before && c.level <= after).map((c) => c.id);
		events.push({
			type: "levelUp",
			level: after,
			unlockedCrops
		});
	}
	return next;
}
/** Cộng kinh nghiệm cho một vườn ngoài luồng lệnh (ví dụ thưởng vì giúp vườn bạn). */
function grantXp(state, amount) {
	const events = [];
	return {
		state: gainXp(state, amount, events),
		events
	};
}
/**
* Đánh dấu một sự cố đang chờ là đã xử lý. Dùng chung cho chủ vườn (`treat`) và khách (`helpTreat`);
* không cộng kinh nghiệm.
*/
function markTreated(state, plot, kind, now) {
	if (!isPlotIndex(plot)) return {
		ok: false,
		reason: "bad_plot"
	};
	const p = state.plots[plot];
	const view = plotView(p, now);
	if (p.kind !== "planted" || view.status !== "growing") return {
		ok: false,
		reason: "wrong_state"
	};
	if (!view.activeIncidents.includes(kind)) return {
		ok: false,
		reason: "no_incident"
	};
	return {
		ok: true,
		state: setPlot(state, plot, {
			kind: "planted",
			planting: {
				...p.planting,
				handled: [...p.planting.handled, kind]
			}
		})
	};
}
/**
* Áp một lệnh của người chơi lên trạng thái vườn tại thời điểm `now`.
* Không sửa `state`; trả trạng thái mới hoặc lý do từ chối.
*/
function applyCommand(state, cmd, now) {
	switch (cmd.type) {
		case "till":
			if (!isPlotIndex(cmd.plot)) return reject("bad_plot");
			if (state.plots[cmd.plot].kind !== "wild") return reject("wrong_state");
			return {
				ok: true,
				state: setPlot(state, cmd.plot, { kind: "tilled" }),
				events: []
			};
		case "sow": {
			if (!isPlotIndex(cmd.plot)) return reject("bad_plot");
			if (state.plots[cmd.plot].kind !== "tilled") return reject("wrong_state");
			const crop = cropDef(cmd.cropId);
			if (!crop) return reject("unknown_crop");
			if (levelForXp(state.xp) < crop.level) return reject("level_too_low");
			const have = state.seeds[crop.id] ?? 0;
			if (have < 1) return reject("no_seed");
			if (!Number.isInteger(cmd.seed) || cmd.seed < 0 || cmd.seed > 2 ** 32 - 1) return reject("bad_seed");
			return {
				ok: true,
				state: {
					...setPlot(state, cmd.plot, {
						kind: "planted",
						planting: {
							cropId: crop.id,
							plantedAt: now,
							seed: cmd.seed,
							handled: [],
							stolen: 0,
							thieves: []
						}
					}),
					seeds: {
						...state.seeds,
						[crop.id]: have - 1
					}
				},
				events: []
			};
		}
		case "harvest": {
			if (!isPlotIndex(cmd.plot)) return reject("bad_plot");
			const view = plotView(state.plots[cmd.plot], now);
			if (view.status !== "ripe") return reject("wrong_state");
			const crop = cropDef(view.cropId);
			const missed = view.missedIncidents;
			const plot = state.plots[cmd.plot];
			const stolen = plot.kind === "planted" ? plot.planting.stolen : 0;
			const qty = Math.max(0, yieldFor(crop.baseYield, missed) - stolen);
			const events = [{
				type: "harvested",
				cropId: crop.id,
				qty,
				missed,
				stolen
			}];
			let next = setPlot(state, cmd.plot, { kind: "wild" });
			next = {
				...next,
				produce: {
					...state.produce,
					[crop.id]: (state.produce[crop.id] ?? 0) + qty
				}
			};
			next = gainXp(next, crop.xp, events);
			return {
				ok: true,
				state: next,
				events
			};
		}
		case "treat": {
			const treated = markTreated(state, cmd.plot, cmd.kind, now);
			if (!treated.ok) return reject(treated.reason);
			const events = [];
			return {
				ok: true,
				state: gainXp(treated.state, 1, events),
				events
			};
		}
		case "unlockPlot": {
			if (!isPlotIndex(cmd.plot)) return reject("bad_plot");
			if (state.plots[cmd.plot].kind !== "locked") return reject("wrong_state");
			if (state.plots.findIndex((p) => p.kind === "locked") !== cmd.plot) return reject("not_next_plot");
			if (levelForXp(state.xp) < plotUnlockLevel(cmd.plot)) return reject("level_too_low");
			const cost = plotUnlockCost(cmd.plot);
			if (state.gold < cost) return reject("not_enough_gold");
			return {
				ok: true,
				state: {
					...setPlot(state, cmd.plot, { kind: "wild" }),
					gold: state.gold - cost
				},
				events: [{
					type: "gold",
					delta: -cost
				}]
			};
		}
		case "buySeeds": {
			const crop = cropDef(cmd.cropId);
			if (!crop) return reject("unknown_crop");
			if (!isQuantity(cmd.qty)) return reject("bad_quantity");
			if (levelForXp(state.xp) < crop.level) return reject("level_too_low");
			const cost = crop.seedPrice * cmd.qty;
			if (state.gold < cost) return reject("not_enough_gold");
			return {
				ok: true,
				state: {
					...state,
					gold: state.gold - cost,
					seeds: {
						...state.seeds,
						[crop.id]: (state.seeds[crop.id] ?? 0) + cmd.qty
					}
				},
				events: [{
					type: "gold",
					delta: -cost
				}]
			};
		}
		case "sellProduce": {
			const crop = cropDef(cmd.cropId);
			if (!crop) return reject("unknown_crop");
			if (!isQuantity(cmd.qty)) return reject("bad_quantity");
			const have = state.produce[crop.id] ?? 0;
			if (have < cmd.qty) return reject("not_enough_produce");
			const gain = crop.sellPrice * cmd.qty;
			return {
				ok: true,
				state: {
					...state,
					gold: addGold(state.gold, gain),
					produce: {
						...state.produce,
						[crop.id]: have - cmd.qty
					}
				},
				events: [{
					type: "gold",
					delta: gain
				}]
			};
		}
		case "sellAll": {
			let gain = 0;
			const produce = { ...state.produce };
			for (const crop of CROPS) {
				gain += crop.sellPrice * (produce[crop.id] ?? 0);
				if (crop.id in produce) produce[crop.id] = 0;
			}
			if (gain === 0) return reject("nothing_to_sell");
			return {
				ok: true,
				state: {
					...state,
					gold: addGold(state.gold, gain),
					produce
				},
				events: [{
					type: "gold",
					delta: gain
				}]
			};
		}
		case "rename": {
			const name = normalizeName(cmd.name);
			if (name === null) return reject("bad_name");
			return {
				ok: true,
				state: {
					...state,
					playerName: name
				},
				events: []
			};
		}
	}
}
// src/rules/visit.ts
/**
* Số quả một lần hái trộm lấy được, khi vụ có sản lượng `cropYield` (đã trừ sự cố bỏ lỡ)
* và đã bị trộm `alreadyStolen` quả. 0 nghĩa là đã chạm trần.
*/
function stealAmount(cropYield, alreadyStolen) {
	const perVisit = Math.max(1, Math.floor(cropYield * 10 / 100));
	const cap = Math.max(1, Math.floor(cropYield * 30 / 100));
	return Math.max(0, Math.min(perVisit, cap - alreadyStolen));
}
/** Khách xử lý giúp một sự cố trong vườn của chủ. Không ai được kinh nghiệm ở đây. */
function helpTreat(owner, plot, kind, now) {
	const r = markTreated(owner, plot, kind, now);
	return r.ok ? {
		ok: true,
		owner: r.state
	} : r;
}
/** Khách `visitorId` hái trộm ô `plot` đã chín trong vườn của chủ. */
function steal(owner, visitor, visitorId, plot, now) {
	if (!isPlotIndex(plot)) return {
		ok: false,
		reason: "bad_plot"
	};
	const p = owner.plots[plot];
	const view = plotView(p, now);
	if (p.kind !== "planted" || view.status !== "ripe") return {
		ok: false,
		reason: "wrong_state"
	};
	const { planting } = p;
	if (planting.thieves.includes(visitorId)) return {
		ok: false,
		reason: "already_stole"
	};
	const crop = cropDef(planting.cropId);
	const qty = stealAmount(yieldFor(crop.baseYield, view.missedIncidents), planting.stolen);
	if (qty === 0) return {
		ok: false,
		reason: "nothing_to_steal"
	};
	return {
		ok: true,
		owner: setPlot(owner, plot, {
			kind: "planted",
			planting: {
				...planting,
				stolen: planting.stolen + qty,
				thieves: [...planting.thieves, visitorId]
			}
		}),
		visitor: {
			...visitor,
			produce: {
				...visitor.produce,
				[crop.id]: (visitor.produce[crop.id] ?? 0) + qty
			}
		},
		cropId: crop.id,
		qty
	};
}
function visitFarmView(owner, viewerId) {
	return {
		playerName: owner.playerName,
		level: levelForXp(owner.xp),
		plots: owner.plots.map((p) => p.kind === "planted" ? {
			kind: "planted",
			planting: {
				...p.planting,
				thieves: p.planting.thieves.includes(viewerId) ? [viewerId] : []
			}
		} : p)
	};
}
/** Số liệu tóm tắt cho danh sách bạn bè. `incidents` là số ô đang lớn có sự cố đang chờ. */
function farmSummary(state, now) {
	let ripe = 0;
	let incidents = 0;
	for (const p of state.plots) {
		const view = plotView(p, now);
		if (view.status === "ripe") ripe++;
		else if (view.activeIncidents.length > 0) incidents++;
	}
	return {
		level: levelForXp(state.xp),
		ripe,
		incidents
	};
}
// src/server/routes/account.ts
/** Số việc mới của một người kể từ lần cuối họ mở bảng tin và nhật ký. Dùng cho cả me và poll. */
async function noticesFor(ctx, user) {
	const { store } = ctx.deps;
	const [incoming, messages, log] = await Promise.all([
		store.listIncomingIds(user.id),
		store.countMessagesSince(user.id, user.boardSeenAt, user.id),
		store.countLogSince(user.id, user.logSeenAt)
	]);
	return {
		requests: incoming.length,
		messages,
		helps: log.help,
		steals: log.steal
	};
}
async function meBody(ctx, user) {
	const farm = await ctx.deps.store.getFarm(user.id);
	if (!farm) throw new HttpError(500, "server_error");
	return {
		user: {
			id: user.id,
			username: user.username
		},
		farm: farm.state,
		rev: farm.rev,
		notices: await noticesFor(ctx, user)
	};
}
/** Mở phiên mới và trả câu trả lời kèm cookie. */
async function startSession(ctx, user) {
	const token = ctx.deps.randomToken();
	await ctx.deps.store.createSession(hashToken(token), user.id, ctx.now + SESSION_MS);
	return json(ctx, await meBody(ctx, user), { headers: { "set-cookie": sessionCookie(token, ctx.deps.secureCookies) } });
}
async function register(ctx) {
	const body = await readJson(ctx);
	const username = normalizeUsername(body.username);
	if (!username || username.startsWith("zz_test_")) throw new HttpError(400, "bad_username");
	if (!isValidPassword(body.password)) throw new HttpError(400, "bad_password");
	const displayName = normalizeName(body.displayName);
	if (!displayName) throw new HttpError(400, "bad_name");
	const user = await ctx.deps.store.createUser(username, await hashPassword(body.password), newFarm(displayName), ctx.now);
	if (!user) throw new HttpError(409, "username_taken");
	return startSession(ctx, user);
}
async function login(ctx) {
	const body = await readJson(ctx);
	const username = normalizeUsername(body.username);
	const password = typeof body.password === "string" ? body.password : "";
	const user = username ? await ctx.deps.store.getUserByUsername(username) : null;
	if (!user) throw new HttpError(401, "bad_credentials");
	if (!await ctx.deps.store.beginLoginAttempt(user.id, ctx.now, 5, 3e5)) throw new HttpError(429, "locked");
	if (!await verifyPassword(password, user.passwordHash)) throw new HttpError(401, "bad_credentials");
	await ctx.deps.store.updateUser(user.id, {
		failedLogins: 0,
		lockedUntil: 0
	});
	return startSession(ctx, user);
}
async function logout(ctx) {
	if (ctx.tokenHash) await ctx.deps.store.deleteSession(ctx.tokenHash);
	return json(ctx, {}, { headers: { "set-cookie": clearSessionCookie(ctx.deps.secureCookies) } });
}
async function me(ctx) {
	return json(ctx, await meBody(ctx, requireUser(ctx)));
}
var accountRoutes = [
	{
		method: "POST",
		pattern: "/api/register",
		handler: register
	},
	{
		method: "POST",
		pattern: "/api/login",
		handler: login
	},
	{
		method: "POST",
		pattern: "/api/logout",
		handler: logout
	},
	{
		method: "GET",
		pattern: "/api/me",
		handler: me
	}
];
// src/server/validate.ts
var INCIDENTS = [
	"dry",
	"pest",
	"weed"
];
function isIncidentKind(v) {
	return typeof v === "string" && INCIDENTS.includes(v);
}
var isNum = (v) => typeof v === "number";
var isStr = (v) => typeof v === "string";
/**
* Đọc một lệnh từ thân yêu cầu. Chỉ kiểm tra hình dạng và kiểu; giá trị vô lý (ô 1e9, số lượng âm)
* vẫn đi qua để luật chơi từ chối với lý do rõ ràng. Sai hình dạng → null.
* Với `sow`, `seed` của trình duyệt bị bỏ; máy chủ tự điền.
*/
function parseCommand(raw) {
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
	const c = raw;
	switch (c.type) {
		case "till":
		case "harvest":
		case "unlockPlot": return isNum(c.plot) ? {
			type: c.type,
			plot: c.plot
		} : null;
		case "sow": return isNum(c.plot) && isStr(c.cropId) ? {
			type: "sow",
			plot: c.plot,
			cropId: c.cropId,
			seed: 0
		} : null;
		case "treat": return isNum(c.plot) && isIncidentKind(c.kind) ? {
			type: "treat",
			plot: c.plot,
			kind: c.kind
		} : null;
		case "buySeeds":
		case "sellProduce": return isStr(c.cropId) && isNum(c.qty) ? {
			type: c.type,
			cropId: c.cropId,
			qty: c.qty
		} : null;
		case "sellAll": return { type: "sellAll" };
		case "rename": return isStr(c.name) ? {
			type: "rename",
			name: c.name
		} : null;
		default: return null;
	}
}
/** Lời nhắn hợp lệ sau khi cắt khoảng trắng đầu cuối: 1–200 ký tự, không xuống dòng. Sai → null. */
function normalizeMessage(raw) {
	if (typeof raw !== "string") return null;
	const text = raw.trim();
	if (/[\r\n]/.test(text)) return null;
	const chars = [...text].length;
	return chars >= 1 && chars <= 200 ? text : null;
}
async function areFriends(store, a, b) {
	return (await store.getRelation(a, b))?.status === "friends";
}
/** Thông tin hiển thị của các tài khoản, kèm số liệu vườn. Bỏ qua id không còn tồn tại. */
async function friendInfos(ctx, ids) {
	if (ids.length === 0) return [];
	const { store } = ctx.deps;
	const [users, farms] = await Promise.all([store.getUsersByIds(ids), store.getFarms(ids)]);
	const farmOf = new Map(farms.map((f) => [f.userId, f.state]));
	const out = [];
	for (const u of users) {
		const farm = farmOf.get(u.id);
		if (!farm) continue;
		out.push({
			id: u.id,
			username: u.username,
			displayName: farm.playerName,
			...farmSummary(farm, ctx.now)
		});
	}
	return out;
}
var basic = ({ id, username, displayName, level }) => ({
	id,
	username,
	displayName,
	level
});
var byName = (a, b) => a.displayName.localeCompare(b.displayName, "vi") || (a.username < b.username ? -1 : 1);
async function search(ctx) {
	const me = requireUser(ctx);
	const q = (ctx.url.searchParams.get("q") ?? "").trim().toLowerCase();
	if (q.length < 3) throw new HttpError(400, "too_short");
	const { store } = ctx.deps;
	const infos = await friendInfos(ctx, (await store.searchUsers(q, 11)).filter((u) => u.id !== me.id).slice(0, 10).map((u) => u.id));
	const users = [];
	for (const info of infos.sort((a, b) => a.username < b.username ? -1 : 1)) {
		const rel = await store.getRelation(me.id, info.id);
		const relation = !rel ? "none" : rel.status === "friends" ? "friends" : rel.requesterId === me.id ? "outgoing" : "incoming";
		users.push({
			...basic(info),
			relation
		});
	}
	return json(ctx, { users });
}
async function list(ctx) {
	const me = requireUser(ctx);
	const { store } = ctx.deps;
	const [friendIds, incomingIds, outgoingIds] = await Promise.all([
		store.listFriendIds(me.id),
		store.listIncomingIds(me.id),
		store.listOutgoingIds(me.id)
	]);
	const [friends, incoming, outgoing] = await Promise.all([
		friendInfos(ctx, friendIds),
		friendInfos(ctx, incomingIds),
		friendInfos(ctx, outgoingIds)
	]);
	return json(ctx, {
		friends: friends.sort((a, b) => b.ripe - a.ripe || byName(a, b)),
		incoming: incoming.map(basic).sort(byName),
		outgoing: outgoing.map(basic).sort(byName)
	});
}
async function isFull(store, userId) {
	return (await store.listFriendIds(userId)).length >= 50;
}
async function request(ctx) {
	const me = requireUser(ctx);
	const { store } = ctx.deps;
	const username = normalizeUsername((await readJson(ctx)).username);
	const target = username ? await store.getUserByUsername(username) : null;
	if (!target) throw new HttpError(404, "not_found");
	if (target.id === me.id) throw new HttpError(400, "self");
	const rel = await store.getRelation(me.id, target.id);
	if (rel?.status === "friends") throw new HttpError(409, "already_friends");
	if (rel && rel.requesterId === me.id) throw new HttpError(409, "already_requested");
	if (await isFull(store, me.id) || await isFull(store, target.id)) throw new HttpError(409, "friend_limit");
	if (rel) {
		await store.acceptRequest(me.id, target.id);
		return json(ctx, { status: "friends" });
	}
	if ((await store.listOutgoingIds(me.id)).length >= 20) throw new HttpError(409, "request_limit");
	await store.putRequest(me.id, target.id, ctx.now);
	return json(ctx, { status: "pending" });
}
async function otherId(ctx) {
	const userId = (await readJson(ctx)).userId;
	if (typeof userId !== "string" || userId === "") throw new HttpError(400, "bad_request");
	return userId;
}
/** Lời mời đang chờ do `otherUserId` gửi cho mình, hoặc 404. */
async function requireIncoming(ctx, meId, otherUserId) {
	const rel = await ctx.deps.store.getRelation(meId, otherUserId);
	if (!rel || rel.status !== "pending" || rel.requesterId !== otherUserId) throw new HttpError(404, "not_found");
}
async function accept(ctx) {
	const me = requireUser(ctx);
	const other = await otherId(ctx);
	await requireIncoming(ctx, me.id, other);
	const { store } = ctx.deps;
	if (await isFull(store, me.id) || await isFull(store, other)) throw new HttpError(409, "friend_limit");
	await store.acceptRequest(me.id, other);
	return json(ctx, {});
}
async function decline(ctx) {
	const me = requireUser(ctx);
	const other = await otherId(ctx);
	await requireIncoming(ctx, me.id, other);
	await ctx.deps.store.removeRelation(me.id, other);
	return json(ctx, {});
}
/** Hủy kết bạn, hoặc rút lời mời mình đã gửi. Lời mời người khác gửi thì phải dùng decline. */
async function remove$1(ctx) {
	const me = requireUser(ctx);
	const other = await otherId(ctx);
	const rel = await ctx.deps.store.getRelation(me.id, other);
	if (!rel || rel.status === "pending" && rel.requesterId !== me.id) throw new HttpError(404, "not_found");
	await ctx.deps.store.removeRelation(me.id, other);
	return json(ctx, {});
}
var friendRoutes = [
	{
		method: "GET",
		pattern: "/api/users/search",
		handler: search
	},
	{
		method: "GET",
		pattern: "/api/friends",
		handler: list
	},
	{
		method: "POST",
		pattern: "/api/friends/request",
		handler: request
	},
	{
		method: "POST",
		pattern: "/api/friends/accept",
		handler: accept
	},
	{
		method: "POST",
		pattern: "/api/friends/decline",
		handler: decline
	},
	{
		method: "POST",
		pattern: "/api/friends/remove",
		handler: remove$1
	}
];
/** Bảng tin chỉ dành cho chủ vườn và bạn của chủ vườn. */
async function requireBoardAccess(ctx, ownerId) {
	const me = requireUser(ctx);
	if (ownerId !== me.id && !await areFriends(ctx.deps.store, me.id, ownerId)) throw new HttpError(403, "not_friend");
	return me;
}
/** Tên hiển thị hiện tại của các tài khoản; người không còn vườn thì để tên đăng nhập trống. */
async function displayNames(ctx, ids) {
	const unique = [...new Set(ids)];
	const farms = unique.length > 0 ? await ctx.deps.store.getFarms(unique) : [];
	return new Map(farms.map((f) => [f.userId, f.state.playerName]));
}
async function boardBody(ctx, ownerId, viewerId) {
	const rows = await ctx.deps.store.listMessages(ownerId, 50);
	const names = await displayNames(ctx, rows.map((m) => m.authorId));
	return { messages: rows.map((m) => ({
		id: m.id,
		authorId: m.authorId,
		authorName: names.get(m.authorId) ?? "?",
		text: m.text,
		at: m.at,
		canDelete: viewerId === ownerId || viewerId === m.authorId
	})) };
}
async function read(ctx, params) {
	const ownerId = params.userId;
	return json(ctx, await boardBody(ctx, ownerId, (await requireBoardAccess(ctx, ownerId)).id));
}
async function write(ctx, params) {
	const ownerId = params.userId;
	const me = await requireBoardAccess(ctx, ownerId);
	const text = normalizeMessage((await readJson(ctx)).text);
	if (text === null) throw new HttpError(400, "bad_message");
	const { store } = ctx.deps;
	const fresh = await store.getUserById(me.id) ?? me;
	if (fresh.lastMessageAt > 0 && ctx.now - fresh.lastMessageAt < 1e4) throw new HttpError(429, "too_fast");
	await store.updateUser(me.id, { lastMessageAt: ctx.now });
	await store.addMessage(ownerId, me.id, text, ctx.now);
	return json(ctx, await boardBody(ctx, ownerId, me.id));
}
async function remove(ctx) {
	const me = requireUser(ctx);
	const { id } = await readJson(ctx);
	if (typeof id !== "string" || id === "") throw new HttpError(400, "bad_request");
	const message = await ctx.deps.store.getMessage(id);
	if (!message) throw new HttpError(404, "not_found");
	if (message.farmOwnerId !== me.id && message.authorId !== me.id) throw new HttpError(403, "forbidden");
	await ctx.deps.store.deleteMessage(id);
	return json(ctx, {});
}
async function log(ctx) {
	const me = requireUser(ctx);
	const rows = await ctx.deps.store.listLog(me.id, 100);
	const names = await displayNames(ctx, rows.map((l) => l.actorId));
	return json(ctx, { entries: rows.map((l) => ({
		id: l.id,
		actorName: names.get(l.actorId) ?? "?",
		kind: l.kind,
		plot: l.plot,
		cropId: l.cropId,
		qty: l.qty,
		incident: l.incident,
		at: l.at
	})) });
}
async function seen(ctx) {
	const me = requireUser(ctx);
	const { what } = await readJson(ctx);
	if (what === "board") await ctx.deps.store.updateUser(me.id, { boardSeenAt: ctx.now });
	else if (what === "log") await ctx.deps.store.updateUser(me.id, { logSeenAt: ctx.now });
	else throw new HttpError(400, "bad_request");
	return json(ctx, {});
}
var boardRoutes = [
	{
		method: "GET",
		pattern: "/api/farms/:userId/board",
		handler: read
	},
	{
		method: "POST",
		pattern: "/api/farms/:userId/board",
		handler: write
	},
	{
		method: "POST",
		pattern: "/api/board/delete",
		handler: remove
	},
	{
		method: "GET",
		pattern: "/api/log",
		handler: log
	},
	{
		method: "POST",
		pattern: "/api/seen",
		handler: seen
	}
];
async function command(ctx) {
	const user = requireUser(ctx);
	const body = await readJson(ctx);
	const id = body.id;
	const cmd = parseCommand(body.cmd);
	if (typeof id !== "string" || id.length < 8 || id.length > 64 || !cmd) throw new HttpError(400, "bad_request");
	if (cmd.type === "sow") cmd.seed = ctx.deps.randomSeed();
	for (let attempt = 0; attempt < 3; attempt++) {
		const row = await ctx.deps.store.getFarm(user.id);
		if (!row) throw new HttpError(500, "server_error");
		if (row.lastCmdId === id) return json(ctx, {
			ok: true,
			farm: row.state,
			rev: row.rev,
			events: []
		});
		const result = applyCommand(row.state, cmd, ctx.now);
		if (!result.ok) return json(ctx, {
			ok: false,
			reason: result.reason,
			farm: row.state,
			rev: row.rev
		});
		if (await ctx.deps.store.saveFarm(user.id, result.state, row.rev, id)) return json(ctx, {
			ok: true,
			farm: result.state,
			rev: row.rev + 1,
			events: result.events
		});
	}
	throw new HttpError(503, "busy");
}
async function poll(ctx) {
	const user = requireUser(ctx);
	const row = await ctx.deps.store.getFarm(user.id);
	if (!row) throw new HttpError(500, "server_error");
	return json(ctx, {
		farm: row.state,
		rev: row.rev,
		notices: await noticesFor(ctx, user)
	});
}
var farmRoutes = [{
	method: "POST",
	pattern: "/api/farm/command",
	handler: command
}, {
	method: "GET",
	pattern: "/api/poll",
	handler: poll
}];
// src/server/routes/visit.ts
/** Chỉ bạn của chủ vườn mới được vào. Người lạ, chính mình và id không tồn tại đều nhận cùng một lỗi. */
async function requireFriendOf(ctx, ownerId) {
	const me = requireUser(ctx);
	if (ownerId === me.id || !await areFriends(ctx.deps.store, me.id, ownerId)) throw new HttpError(403, "not_friend");
	return me;
}
async function loadBoth(ctx, ownerId, visitorId) {
	const [owner, visitor] = await Promise.all([ctx.deps.store.getFarm(ownerId), ctx.deps.store.getFarm(visitorId)]);
	if (!owner) throw new HttpError(403, "not_friend");
	if (!visitor) throw new HttpError(500, "server_error");
	return {
		owner,
		visitor
	};
}
async function view(ctx, params) {
	const ownerId = params.userId;
	const me = await requireFriendOf(ctx, ownerId);
	const { store } = ctx.deps;
	const [owner, farm] = await Promise.all([store.getUserById(ownerId), store.getFarm(ownerId)]);
	if (!owner || !farm) throw new HttpError(403, "not_friend");
	return json(ctx, {
		owner: {
			id: owner.id,
			username: owner.username
		},
		farm: visitFarmView(farm.state, me.id)
	});
}
async function help(ctx, params) {
	const ownerId = params.userId;
	const me = await requireFriendOf(ctx, ownerId);
	const { plot, kind } = await readJson(ctx);
	if (typeof plot !== "number" || !Number.isInteger(plot) || !isIncidentKind(kind)) throw new HttpError(400, "bad_request");
	const { store } = ctx.deps;
	const today = vnDay(ctx.now);
	for (let attempt = 0; attempt < 3; attempt++) {
		const { owner, visitor } = await loadBoth(ctx, ownerId, me.id);
		const result = helpTreat(owner.state, plot, kind, ctx.now);
		if (!result.ok) return json(ctx, {
			ok: false,
			reason: result.reason,
			farm: visitFarmView(owner.state, me.id)
		});
		const user = await store.getUserById(me.id) ?? me;
		const earnedToday = user.helpXpDay === today ? user.helpXpCount : 0;
		const xpGranted = earnedToday + 1 <= 30;
		let events = [];
		let mine = visitor.state;
		if (xpGranted) ({state: mine, events} = grantXp(visitor.state, 1));
		const before = owner.state.plots[plot];
		if (await store.commitVisit({
			owner: {
				id: ownerId,
				state: result.owner,
				rev: owner.rev
			},
			...xpGranted ? {
				visitor: {
					id: me.id,
					state: mine,
					rev: visitor.rev
				},
				helpXp: {
					userId: me.id,
					day: today,
					count: earnedToday + 1
				}
			} : {},
			log: {
				farmOwnerId: ownerId,
				actorId: me.id,
				kind: "help",
				plot,
				incident: kind,
				qty: 0,
				at: ctx.now,
				cropId: before.kind === "planted" ? before.planting.cropId : "cai_trang"
			}
		})) return json(ctx, {
			ok: true,
			farm: visitFarmView(result.owner, me.id),
			xpGranted,
			me: {
				farm: mine,
				rev: xpGranted ? visitor.rev + 1 : visitor.rev
			},
			events
		});
	}
	throw new HttpError(503, "busy");
}
async function stealFrom(ctx, params) {
	const ownerId = params.userId;
	const me = await requireFriendOf(ctx, ownerId);
	const { plot } = await readJson(ctx);
	if (typeof plot !== "number" || !Number.isInteger(plot)) throw new HttpError(400, "bad_request");
	for (let attempt = 0; attempt < 3; attempt++) {
		const { owner, visitor } = await loadBoth(ctx, ownerId, me.id);
		const result = steal(owner.state, visitor.state, me.id, plot, ctx.now);
		if (!result.ok) return json(ctx, {
			ok: false,
			reason: result.reason,
			farm: visitFarmView(owner.state, me.id)
		});
		if (await ctx.deps.store.commitVisit({
			owner: {
				id: ownerId,
				state: result.owner,
				rev: owner.rev
			},
			visitor: {
				id: me.id,
				state: result.visitor,
				rev: visitor.rev
			},
			log: {
				farmOwnerId: ownerId,
				actorId: me.id,
				kind: "steal",
				plot,
				cropId: result.cropId,
				qty: result.qty,
				incident: null,
				at: ctx.now
			}
		})) return json(ctx, {
			ok: true,
			farm: visitFarmView(result.owner, me.id),
			cropId: result.cropId,
			qty: result.qty,
			me: {
				farm: result.visitor,
				rev: visitor.rev + 1
			}
		});
	}
	throw new HttpError(503, "busy");
}
var visitRoutes = [
	{
		method: "GET",
		pattern: "/api/farms/:userId",
		handler: view
	},
	{
		method: "POST",
		pattern: "/api/farms/:userId/help",
		handler: help
	},
	{
		method: "POST",
		pattern: "/api/farms/:userId/steal",
		handler: stealFrom
	}
];
var ROUTES = [
	...accountRoutes,
	...farmRoutes,
	...friendRoutes,
	...visitRoutes,
	...boardRoutes
];
/** Tìm người dùng của phiên trong cookie; gia hạn phiên nếu đã dùng được hơn một ngày. */
async function attachUser(ctx) {
	const token = readSessionToken(ctx.req.headers.get("cookie"));
	if (!token) return;
	const tokenHash = hashToken(token);
	const session = await ctx.deps.store.getSession(tokenHash);
	if (!session) return;
	if (session.expiresAt <= ctx.now) {
		await ctx.deps.store.deleteSession(tokenHash);
		return;
	}
	ctx.tokenHash = tokenHash;
	ctx.user = await ctx.deps.store.getUserById(session.userId);
	if (ctx.user && session.expiresAt - ctx.now < 25056e5) {
		await ctx.deps.store.touchSession(tokenHash, ctx.now + SESSION_MS);
		ctx.renewCookie = sessionCookie(token, ctx.deps.secureCookies);
	}
}
/** Toàn bộ API là một hàm nhận Request trả Response, không dính tới nền tảng chạy nó. */
function createApp(deps) {
	return async (req) => {
		const url = new URL(req.url);
		const ctx = {
			deps,
			req,
			url,
			now: deps.now(),
			user: null,
			tokenHash: null,
			renewCookie: null
		};
		try {
			for (const route of ROUTES) {
				if (route.method !== req.method) continue;
				const params = matchPath(route.pattern, url.pathname);
				if (!params) continue;
				await attachUser(ctx);
				const res = await route.handler(ctx, params);
				if (ctx.renewCookie && !res.headers.has("set-cookie")) res.headers.append("set-cookie", ctx.renewCookie);
				return res;
			}
			throw new HttpError(404, "not_found");
		} catch (err) {
			if (err instanceof HttpError) return json(ctx, { error: err.code }, { status: err.status });
			console.error("[api] lỗi không mong đợi:", err);
			return json(ctx, { error: "server_error" }, { status: 500 });
		}
	};
}
// src/server/memoryStore.ts
var clone = (v) => structuredClone(v);
var pairKey = (x, y) => x < y ? `${x}|${y}` : `${y}|${x}`;
/** Store giữ mọi thứ trong bộ nhớ: dùng cho kiểm thử và chơi thử khi chưa có cơ sở dữ liệu. */
var MemoryStore = class {
	/** Số lần ghi vườn kế tiếp (saveFarm, commitVisit) sẽ báo lệch rev. Chỉ để kiểm thử xung đột. */
	failNextSave = 0;
	nextId = 1;
	users = /* @__PURE__ */ new Map();
	sessions = /* @__PURE__ */ new Map();
	farms = /* @__PURE__ */ new Map();
	friendships = /* @__PURE__ */ new Map();
	messages = [];
	log = [];
	id(prefix) {
		return `${prefix}${this.nextId++}`;
	}
	async createUser(username, passwordHash, farm, now) {
		for (const u of this.users.values()) if (u.username === username) return null;
		const user = {
			id: this.id("u"),
			username,
			passwordHash,
			createdAt: now,
			failedLogins: 0,
			lockedUntil: 0,
			helpXpDay: "",
			helpXpCount: 0,
			boardSeenAt: now,
			logSeenAt: now,
			lastMessageAt: 0
		};
		this.users.set(user.id, user);
		this.farms.set(user.id, {
			userId: user.id,
			state: clone(farm),
			rev: 0,
			lastCmdId: null
		});
		return clone(user);
	}
	async getUserById(id) {
		const u = this.users.get(id);
		return u ? clone(u) : null;
	}
	async getUsersByIds(ids) {
		return ids.flatMap((id) => {
			const u = this.users.get(id);
			return u ? [clone(u)] : [];
		});
	}
	async getUserByUsername(username) {
		for (const u of this.users.values()) if (u.username === username) return clone(u);
		return null;
	}
	async updateUser(id, patch) {
		const u = this.users.get(id);
		if (u) Object.assign(u, patch);
	}
	async beginLoginAttempt(id, now, maxAttempts, lockMs) {
		const u = this.users.get(id);
		if (!u || now < u.lockedUntil) return false;
		u.failedLogins += 1;
		if (u.failedLogins >= maxAttempts) {
			u.failedLogins = 0;
			u.lockedUntil = now + lockMs;
		}
		return true;
	}
	async searchUsers(prefix, limit) {
		return [...this.users.values()].filter((u) => u.username.startsWith(prefix)).sort((x, y) => x.username < y.username ? -1 : 1).slice(0, limit).map(clone);
	}
	async createSession(tokenHash, userId, expiresAt) {
		this.sessions.set(tokenHash, {
			userId,
			expiresAt
		});
	}
	async getSession(tokenHash) {
		const s = this.sessions.get(tokenHash);
		return s ? { ...s } : null;
	}
	async touchSession(tokenHash, expiresAt) {
		const s = this.sessions.get(tokenHash);
		if (s) s.expiresAt = expiresAt;
	}
	async deleteSession(tokenHash) {
		this.sessions.delete(tokenHash);
	}
	async getFarm(userId) {
		const f = this.farms.get(userId);
		return f ? clone(f) : null;
	}
	async getFarms(userIds) {
		return userIds.flatMap((id) => {
			const f = this.farms.get(id);
			return f ? [clone(f)] : [];
		});
	}
	conflictInjected() {
		if (this.failNextSave <= 0) return false;
		this.failNextSave--;
		return true;
	}
	async saveFarm(userId, state, expectedRev, lastCmdId) {
		if (this.conflictInjected()) return false;
		const f = this.farms.get(userId);
		if (!f || f.rev !== expectedRev) return false;
		this.farms.set(userId, {
			userId,
			state: clone(state),
			rev: expectedRev + 1,
			lastCmdId
		});
		return true;
	}
	async commitVisit(c) {
		if (this.conflictInjected()) return false;
		const owner = this.farms.get(c.owner.id);
		if (!owner || owner.rev !== c.owner.rev) return false;
		if (c.visitor) {
			const visitor = this.farms.get(c.visitor.id);
			if (!visitor || visitor.rev !== c.visitor.rev) return false;
			this.farms.set(c.visitor.id, {
				...visitor,
				state: clone(c.visitor.state),
				rev: visitor.rev + 1
			});
		}
		this.farms.set(c.owner.id, {
			...owner,
			state: clone(c.owner.state),
			rev: owner.rev + 1
		});
		if (c.helpXp) {
			const u = this.users.get(c.helpXp.userId);
			if (u) Object.assign(u, {
				helpXpDay: c.helpXp.day,
				helpXpCount: c.helpXp.count
			});
		}
		this.log.push({
			...c.log,
			id: this.id("l")
		});
		const mine = this.logOf(c.log.farmOwnerId);
		const drop = new Set(mine.slice(100).map((l) => l.id));
		if (drop.size > 0) this.log = this.log.filter((l) => !drop.has(l.id));
		return true;
	}
	async getRelation(a, b) {
		const f = this.friendships.get(pairKey(a, b));
		return f ? {
			status: f.status,
			requesterId: f.requesterId
		} : null;
	}
	async putRequest(fromId, toId, _now) {
		this.friendships.set(pairKey(fromId, toId), {
			a: fromId,
			b: toId,
			status: "pending",
			requesterId: fromId
		});
	}
	async acceptRequest(a, b) {
		const f = this.friendships.get(pairKey(a, b));
		if (f) f.status = "friends";
	}
	async removeRelation(a, b) {
		this.friendships.delete(pairKey(a, b));
	}
	related(userId, pick) {
		const out = [];
		for (const f of this.friendships.values()) if ((f.a === userId || f.b === userId) && pick(f)) out.push(f.a === userId ? f.b : f.a);
		return out;
	}
	async listFriendIds(userId) {
		return this.related(userId, (f) => f.status === "friends");
	}
	async listIncomingIds(userId) {
		return this.related(userId, (f) => f.status === "pending" && f.requesterId !== userId);
	}
	async listOutgoingIds(userId) {
		return this.related(userId, (f) => f.status === "pending" && f.requesterId === userId);
	}
	/** Lời nhắn của một bảng, mới nhất trước (cùng thời điểm thì lời thêm sau đứng trước). */
	boardOf(farmOwnerId) {
		return this.messages.filter((m) => m.farmOwnerId === farmOwnerId).reverse().sort((x, y) => y.at - x.at);
	}
	logOf(farmOwnerId) {
		return this.log.filter((l) => l.farmOwnerId === farmOwnerId).reverse().sort((x, y) => y.at - x.at);
	}
	async addMessage(farmOwnerId, authorId, text, now) {
		const row = {
			id: this.id("m"),
			farmOwnerId,
			authorId,
			text,
			at: now
		};
		this.messages.push(row);
		const drop = new Set(this.boardOf(farmOwnerId).slice(200).map((m) => m.id));
		if (drop.size > 0) this.messages = this.messages.filter((m) => !drop.has(m.id));
		return { ...row };
	}
	async listMessages(farmOwnerId, limit) {
		return this.boardOf(farmOwnerId).slice(0, limit).map(clone);
	}
	async getMessage(id) {
		const m = this.messages.find((x) => x.id === id);
		return m ? { ...m } : null;
	}
	async deleteMessage(id) {
		this.messages = this.messages.filter((m) => m.id !== id);
	}
	async countMessagesSince(farmOwnerId, since, exceptAuthorId) {
		return this.messages.filter((m) => m.farmOwnerId === farmOwnerId && m.at > since && m.authorId !== exceptAuthorId).length;
	}
	async listLog(farmOwnerId, limit) {
		return this.logOf(farmOwnerId).slice(0, limit).map(clone);
	}
	async countLogSince(farmOwnerId, since) {
		const recent = this.log.filter((l) => l.farmOwnerId === farmOwnerId && l.at > since);
		return {
			help: recent.filter((l) => l.kind === "help").length,
			steal: recent.filter((l) => l.kind === "steal").length
		};
	}
};
// src/server/supabaseStore.ts
var USERS = "vuon_nha_users";
var SESSIONS = "vuon_nha_sessions";
var FARMS = "vuon_nha_farms";
var FRIENDSHIPS = "vuon_nha_friendships";
var MESSAGES = "vuon_nha_messages";
var LOG = "vuon_nha_log";
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Cột id là uuid: một chuỗi không đúng dạng thì chắc chắn không có dòng nào, khỏi hỏi cơ sở dữ liệu. */
var isId = (id) => UUID.test(id);
var toUser = (r) => ({
	id: r.id,
	username: r.username,
	passwordHash: r.password_hash,
	createdAt: Number(r.created_at),
	failedLogins: r.failed_logins,
	lockedUntil: Number(r.locked_until),
	helpXpDay: r.help_xp_day,
	helpXpCount: r.help_xp_count,
	boardSeenAt: Number(r.board_seen_at),
	logSeenAt: Number(r.log_seen_at),
	lastMessageAt: Number(r.last_message_at)
});
var toFarm = (r) => ({
	userId: r.user_id,
	state: r.state,
	rev: r.rev,
	lastCmdId: r.last_cmd_id
});
var toMessage = (r) => ({
	id: r.id,
	farmOwnerId: r.farm_owner_id,
	authorId: r.author_id,
	text: r.body,
	at: Number(r.at)
});
var toLog = (r) => ({
	id: r.id,
	farmOwnerId: r.farm_owner_id,
	actorId: r.actor_id,
	kind: r.kind,
	plot: r.plot,
	cropId: r.crop_id,
	qty: r.qty,
	incident: r.incident,
	at: Number(r.at)
});
var USER_COLUMN = {
	passwordHash: "password_hash",
	createdAt: "created_at",
	failedLogins: "failed_logins",
	lockedUntil: "locked_until",
	helpXpDay: "help_xp_day",
	helpXpCount: "help_xp_count",
	boardSeenAt: "board_seen_at",
	logSeenAt: "log_seen_at",
	lastMessageAt: "last_message_at"
};
/** Trả dữ liệu hoặc ném lỗi: mọi lỗi của Supabase thành lỗi 500 ở lớp API, không bao giờ bị nuốt. */
function unwrap(res, what) {
	if (res.error) throw new Error(`Supabase ${what}: ${res.error.message}`);
	return res.data;
}
/** Hai id của một cặp bạn, theo thứ tự lưu trong bảng (user_a < user_b, so như Postgres so uuid). */
function pair(x, y) {
	const a = x.toLowerCase();
	const b = y.toLowerCase();
	return a < b ? {
		user_a: a,
		user_b: b
	} : {
		user_a: b,
		user_b: a
	};
}
/** Store trên Supabase, đi qua API của Supabase bằng khóa bí mật. Chỉ dùng ở phía máy chủ. */
var SupabaseStore = class {
	db;
	constructor(url, secretKey) {
		this.db = createClient(url, secretKey, { auth: {
			autoRefreshToken: false,
			persistSession: false,
			detectSessionInUrl: false
		} });
	}
	async createUser(username, passwordHash, farm, now) {
		const id = unwrap(await this.db.rpc("vuon_nha_register", {
			p_username: username,
			p_password_hash: passwordHash,
			p_farm: farm,
			p_now: now
		}), "register");
		return id ? this.getUserById(id) : null;
	}
	async getUserById(id) {
		if (!isId(id)) return null;
		const row = unwrap(await this.db.from(USERS).select("*").eq("id", id).maybeSingle(), "getUserById");
		return row ? toUser(row) : null;
	}
	async getUsersByIds(ids) {
		const valid = ids.filter(isId);
		if (valid.length === 0) return [];
		const rows = unwrap(await this.db.from(USERS).select("*").in("id", valid), "getUsersByIds");
		const byId = new Map(rows.map((r) => [r.id, toUser(r)]));
		return valid.flatMap((id) => byId.get(id.toLowerCase()) ?? []);
	}
	async getUserByUsername(username) {
		const row = unwrap(await this.db.from(USERS).select("*").eq("username", username).maybeSingle(), "getUserByUsername");
		return row ? toUser(row) : null;
	}
	async updateUser(id, patch) {
		if (!isId(id)) return;
		const columns = {};
		for (const key of Object.keys(patch)) if (patch[key] !== void 0) columns[USER_COLUMN[key]] = patch[key];
		if (Object.keys(columns).length === 0) return;
		unwrap(await this.db.from(USERS).update(columns).eq("id", id), "updateUser");
	}
	async beginLoginAttempt(id, now, maxAttempts, lockMs) {
		if (!isId(id)) return false;
		return unwrap(await this.db.rpc("vuon_nha_begin_login", {
			p_user: id,
			p_now: now,
			p_max: maxAttempts,
			p_lock_ms: lockMs
		}), "beginLoginAttempt") === true;
	}
	async searchUsers(prefix, limit) {
		if (!/^[a-z0-9_]+$/.test(prefix)) return [];
		const pattern = `${prefix.replace(/_/g, "\\_")}%`;
		return unwrap(await this.db.from(USERS).select("*").like("username", pattern).order("username").limit(limit), "searchUsers").map(toUser);
	}
	async createSession(tokenHash, userId, expiresAt) {
		unwrap(await this.db.from(SESSIONS).upsert({
			token_hash: tokenHash,
			user_id: userId,
			expires_at: expiresAt
		}), "createSession");
	}
	async getSession(tokenHash) {
		const row = unwrap(await this.db.from(SESSIONS).select("user_id, expires_at").eq("token_hash", tokenHash).maybeSingle(), "getSession");
		return row ? {
			userId: row.user_id,
			expiresAt: Number(row.expires_at)
		} : null;
	}
	async touchSession(tokenHash, expiresAt) {
		unwrap(await this.db.from(SESSIONS).update({ expires_at: expiresAt }).eq("token_hash", tokenHash), "touchSession");
	}
	async deleteSession(tokenHash) {
		unwrap(await this.db.from(SESSIONS).delete().eq("token_hash", tokenHash), "deleteSession");
	}
	async getFarm(userId) {
		if (!isId(userId)) return null;
		const row = unwrap(await this.db.from(FARMS).select("user_id, state, rev, last_cmd_id").eq("user_id", userId).maybeSingle(), "getFarm");
		return row ? toFarm(row) : null;
	}
	async getFarms(userIds) {
		const valid = userIds.filter(isId);
		if (valid.length === 0) return [];
		const rows = unwrap(await this.db.from(FARMS).select("user_id, state, rev, last_cmd_id").in("user_id", valid), "getFarms");
		const byId = new Map(rows.map((r) => [r.user_id, toFarm(r)]));
		return valid.flatMap((id) => byId.get(id.toLowerCase()) ?? []);
	}
	async saveFarm(userId, state, expectedRev, lastCmdId) {
		if (!isId(userId)) return false;
		return unwrap(await this.db.from(FARMS).update({
			state,
			rev: expectedRev + 1,
			last_cmd_id: lastCmdId,
			updated_at: (/* @__PURE__ */ new Date()).toISOString()
		}).eq("user_id", userId).eq("rev", expectedRev).select("user_id"), "saveFarm").length === 1;
	}
	async commitVisit(c) {
		return unwrap(await this.db.rpc("vuon_nha_commit_visit", { p: c }), "commitVisit") === true;
	}
	async getRelation(a, b) {
		if (!isId(a) || !isId(b)) return null;
		const row = unwrap(await this.db.from(FRIENDSHIPS).select("status, requester_id").match(pair(a, b)).maybeSingle(), "getRelation");
		return row ? {
			status: row.status,
			requesterId: row.requester_id
		} : null;
	}
	async putRequest(fromId, toId, now) {
		unwrap(await this.db.from(FRIENDSHIPS).upsert({
			...pair(fromId, toId),
			status: "pending",
			requester_id: fromId,
			created_at: now
		}), "putRequest");
	}
	async acceptRequest(a, b) {
		if (!isId(a) || !isId(b)) return;
		unwrap(await this.db.from(FRIENDSHIPS).update({ status: "friends" }).match(pair(a, b)), "acceptRequest");
	}
	async removeRelation(a, b) {
		if (!isId(a) || !isId(b)) return;
		unwrap(await this.db.from(FRIENDSHIPS).delete().match(pair(a, b)), "removeRelation");
	}
	/** Id của người kia trong mọi quan hệ của `userId` thỏa `pick`. */
	async related(userId, status, pick) {
		if (!isId(userId)) return [];
		const rows = unwrap(await this.db.from(FRIENDSHIPS).select("user_a, user_b, status, requester_id").eq("status", status).or(`user_a.eq.${userId},user_b.eq.${userId}`).order("created_at"), "friendships");
		const me = userId.toLowerCase();
		return rows.filter(pick).map((r) => r.user_a === me ? r.user_b : r.user_a);
	}
	async listFriendIds(userId) {
		return this.related(userId, "friends", () => true);
	}
	async listIncomingIds(userId) {
		return this.related(userId, "pending", (r) => r.requester_id !== userId.toLowerCase());
	}
	async listOutgoingIds(userId) {
		return this.related(userId, "pending", (r) => r.requester_id === userId.toLowerCase());
	}
	async addMessage(farmOwnerId, authorId, text, now) {
		return toMessage(unwrap(await this.db.rpc("vuon_nha_add_message", {
			p_owner: farmOwnerId,
			p_author: authorId,
			p_body: text,
			p_now: now
		}), "addMessage"));
	}
	async listMessages(farmOwnerId, limit) {
		if (!isId(farmOwnerId)) return [];
		return unwrap(await this.db.from(MESSAGES).select("id, farm_owner_id, author_id, body, at").eq("farm_owner_id", farmOwnerId).order("at", { ascending: false }).order("seq", { ascending: false }).limit(limit), "listMessages").map(toMessage);
	}
	async getMessage(id) {
		if (!isId(id)) return null;
		const row = unwrap(await this.db.from(MESSAGES).select("id, farm_owner_id, author_id, body, at").eq("id", id).maybeSingle(), "getMessage");
		return row ? toMessage(row) : null;
	}
	async deleteMessage(id) {
		if (!isId(id)) return;
		unwrap(await this.db.from(MESSAGES).delete().eq("id", id), "deleteMessage");
	}
	async countMessagesSince(farmOwnerId, since, exceptAuthorId) {
		if (!isId(farmOwnerId)) return 0;
		let query = this.db.from(MESSAGES).select("id", {
			count: "exact",
			head: true
		}).eq("farm_owner_id", farmOwnerId).gt("at", since);
		if (isId(exceptAuthorId)) query = query.neq("author_id", exceptAuthorId);
		const res = await query;
		if (res.error) throw new Error(`Supabase countMessagesSince: ${res.error.message}`);
		return res.count ?? 0;
	}
	async listLog(farmOwnerId, limit) {
		if (!isId(farmOwnerId)) return [];
		return unwrap(await this.db.from(LOG).select("id, farm_owner_id, actor_id, kind, plot, crop_id, qty, incident, at").eq("farm_owner_id", farmOwnerId).order("at", { ascending: false }).order("seq", { ascending: false }).limit(limit), "listLog").map(toLog);
	}
	async countLogSince(farmOwnerId, since) {
		if (!isId(farmOwnerId)) return {
			help: 0,
			steal: 0
		};
		const rows = unwrap(await this.db.from(LOG).select("kind").eq("farm_owner_id", farmOwnerId).gt("at", since), "countLogSince");
		return {
			help: rows.filter((r) => r.kind === "help").length,
			steal: rows.filter((r) => r.kind === "steal").length
		};
	}
};
// src/server/createStore.ts
/** Chọn kho dữ liệu theo biến môi trường. */
function createStore(env) {
	if (env.VERCEL === "1") {
		if (!env.SUPABASE_URL) throw new Error("Thiếu biến môi trường SUPABASE_URL trên Vercel.");
		if (!env.SUPABASE_SECRET_KEY) throw new Error("Thiếu biến môi trường SUPABASE_SECRET_KEY trên Vercel.");
		if (env.VUON_NHA_STORE === "memory") throw new Error("Không dùng VUON_NHA_STORE=memory trên Vercel.");
	}
	if (env.VUON_NHA_STORE === "memory") return new MemoryStore();
	if (env.SUPABASE_URL && env.SUPABASE_SECRET_KEY) return new SupabaseStore(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY);
	console.warn("[api] Chưa có SUPABASE_URL và SUPABASE_SECRET_KEY: dùng dữ liệu trong bộ nhớ, sẽ mất khi tắt máy chủ.");
	return new MemoryStore();
}
function createAppFromEnv(env) {
	return createApp({
		store: createStore(env),
		now: Date.now,
		randomSeed: () => randomInt(2 ** 32),
		randomToken: () => randomBytes(32).toString("base64url"),
		secureCookies: env.VERCEL === "1"
	});
}
// src/server/vercelEntry.ts
/**
* Điểm vào trên Vercel. `vercel.json` chuyển mọi `/api/...` về một hàm duy nhất (`/api`)
* và gửi kèm phần đường dẫn phía sau trong tham số `__path`.
*
* Tài liệu Vercel không nói rõ sau khi rewrite thì `request.url` là đường dẫn gốc hay
* đường dẫn đích, nên hàm này chạy đúng với cả hai: nếu đường dẫn đã là `/api/...` thì giữ,
* nếu chỉ còn `/api` thì dựng lại từ `__path`.
*/
async function originalRequest(request) {
	const url = new URL(request.url, "http://localhost");
	const rest = url.searchParams.get("__path");
	if (rest === null) return request;
	url.searchParams.delete("__path");
	if (url.pathname === "/api" || url.pathname === "/api/" || url.pathname === "/api/index") url.pathname = `/api/${rest}`;
	const init = {
		method: request.method,
		headers: request.headers
	};
	if (request.method !== "GET" && request.method !== "HEAD") init.body = await request.arrayBuffer();
	return new Request(url, init);
}
var app = createAppFromEnv(process.env);
var vercelEntry_default = { async fetch(request) {
	return app(await originalRequest(request));
} };
export { vercelEntry_default as default, originalRequest };
