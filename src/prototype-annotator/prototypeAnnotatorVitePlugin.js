var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
var DEFAULT_ENDPOINT = "/.prototype-annotator/api/annotations";
var DEFAULT_ASSETS_ENDPOINT = "/.prototype-annotator/api/assets";
var DEFAULT_SPECS_ENDPOINT = "/.prototype-annotator/api/specs";
var ASSET_URL_PREFIX = "/prototype-annotator/assets/";
var SPEC_URL_PREFIX = "/prototype-annotator/specs/current/";
var MAX_ASSET_BYTES = 10 * 1024 * 1024;
var ALLOWED_IMAGE_MIME_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
};
function readRequestBody(req) {
    return new Promise(function (resolveBody, reject) {
        var chunks = [];
        req.on("data", function (chunk) { return chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); });
        req.on("end", function () { return resolveBody(Buffer.concat(chunks).toString("utf8")); });
        req.on("error", reject);
    });
}
function writeJsonAtomic(path, data) {
    mkdirSync(dirname(path), { recursive: true });
    var temp = "".concat(path, ".tmp");
    writeFileSync(temp, "".concat(JSON.stringify(data, null, 2), "\n"), "utf8");
    renameSync(temp, path);
}
function writeTextAtomic(path, text) {
    mkdirSync(dirname(path), { recursive: true });
    var temp = "".concat(path, ".tmp");
    writeFileSync(temp, text, "utf8");
    renameSync(temp, path);
}
function sendJson(res, status, data) {
    var text = JSON.stringify(data);
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Length", Buffer.byteLength(text));
    res.end(text);
}
function sanitizeAssetStem(value) {
    var withoutExt = value.replace(/\.[a-zA-Z0-9]+$/, "");
    var sanitized = withoutExt.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
    return sanitized.slice(0, 72) || "clipboard-image";
}
function assetExtension(mimeType, fileName) {
    if (fileName === void 0) { fileName = ""; }
    var normalized = (mimeType || "").split(";", 1)[0].trim().toLowerCase();
    if (ALLOWED_IMAGE_MIME_TYPES[normalized])
        return ALLOWED_IMAGE_MIME_TYPES[normalized];
    var lowerName = fileName.toLowerCase();
    if (lowerName.endsWith(".png"))
        return ".png";
    if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg"))
        return ".jpg";
    if (lowerName.endsWith(".gif"))
        return ".gif";
    if (lowerName.endsWith(".webp"))
        return ".webp";
    throw new Error("Unsupported image type: ".concat(mimeType || fileName || "unknown"));
}
function decodeAssetPayload(payload) {
    var _a, _b, _c;
    var mimeType = String((_a = payload === null || payload === void 0 ? void 0 : payload.mimeType) !== null && _a !== void 0 ? _a : "");
    var base64Text = String((_b = payload === null || payload === void 0 ? void 0 : payload.base64) !== null && _b !== void 0 ? _b : "");
    var dataUrl = String((_c = payload === null || payload === void 0 ? void 0 : payload.dataUrl) !== null && _c !== void 0 ? _c : "");
    if (dataUrl) {
        var match = /^data:([^;,]+);base64,(.+)$/s.exec(dataUrl);
        if (!match)
            throw new Error("dataUrl must be a base64 data URL");
        mimeType = match[1];
        base64Text = match[2];
    }
    if (!base64Text)
        throw new Error("Missing image data");
    var bytes = Buffer.from(base64Text, "base64");
    if (!bytes.length)
        throw new Error("Invalid image data");
    if (bytes.length > MAX_ASSET_BYTES)
        throw new Error("Image exceeds ".concat(MAX_ASSET_BYTES / 1024 / 1024, "MB"));
    return { bytes: bytes, mimeType: mimeType };
}
function writeAsset(assetsDir, payload, publicAssetsDir) {
    var _a, _b, _c;
    var _d = decodeAssetPayload(payload), bytes = _d.bytes, mimeType = _d.mimeType;
    var fileName = String((_a = payload === null || payload === void 0 ? void 0 : payload.fileName) !== null && _a !== void 0 ? _a : "");
    var ext = assetExtension(mimeType, fileName);
    var annotationId = sanitizeAssetStem(String((_b = payload === null || payload === void 0 ? void 0 : payload.annotationId) !== null && _b !== void 0 ? _b : ""));
    var pageKey = sanitizeAssetStem(String((_c = payload === null || payload === void 0 ? void 0 : payload.pageKey) !== null && _c !== void 0 ? _c : ""));
    var sourceStem = sanitizeAssetStem(fileName);
    var prefix = [pageKey, annotationId, sourceStem].filter(function (part) { return part && part !== "clipboard-image"; }).join("-") || "clipboard-image";
    var timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "").replace("T", "-");
    mkdirSync(assetsDir, { recursive: true });
    var outputPath = resolve(assetsDir, "".concat(prefix, "-").concat(timestamp).concat(ext));
    var index = 1;
    while (existsSync(outputPath)) {
        outputPath = resolve(assetsDir, "".concat(prefix, "-").concat(timestamp, "-").concat(index).concat(ext));
        index += 1;
    }
    writeFileSync(outputPath, bytes);
    if (publicAssetsDir) {
        mkdirSync(publicAssetsDir, { recursive: true });
        writeFileSync(resolve(publicAssetsDir, basename(outputPath)), bytes);
    }
    return {
        ok: true,
        src: ASSET_URL_PREFIX + basename(outputPath),
        fileName: basename(outputPath),
        mimeType: mimeType.split(";", 1)[0] || "application/octet-stream",
        bytes: bytes.length,
    };
}
function imageContentType(path) {
    var ext = extname(path).toLowerCase();
    if (ext === ".png")
        return "image/png";
    if (ext === ".jpg" || ext === ".jpeg")
        return "image/jpeg";
    if (ext === ".gif")
        return "image/gif";
    if (ext === ".webp")
        return "image/webp";
    return "application/octet-stream";
}
function resolveSpecPath(specsDir, ref) {
    var normalized = String(ref || "").replace(/\\/g, "/").replace(/^\/+/, "");
    var prefix = "prototype-annotator/specs/current/";
    var rel = normalized.startsWith(prefix)
        ? normalized.slice(prefix.length)
        : normalized.startsWith("specs/current/")
            ? normalized.slice("specs/current/".length)
            : "";
    if (!rel || rel.includes("..") || !rel.endsWith(".md"))
        throw new Error("Invalid spec ref.");
    var specsRoot = resolve(specsDir);
    var outputPath = resolve(specsRoot, rel);
    if ((!outputPath.startsWith(specsRoot + sep) && outputPath !== specsRoot))
        throw new Error("Spec ref escapes specs/current.");
    return outputPath;
}
function markdownContentType() {
    return "text/markdown; charset=utf-8";
}
export function prototypeAnnotatorWritePlugin(options) {
    var _a, _b, _c;
    if (options === void 0) { options = {}; }
    var endpoint = (_a = options.endpoint) !== null && _a !== void 0 ? _a : DEFAULT_ENDPOINT;
    var assetsEndpoint = (_b = options.assetsEndpoint) !== null && _b !== void 0 ? _b : DEFAULT_ASSETS_ENDPOINT;
    var specsEndpoint = (_c = options.specsEndpoint) !== null && _c !== void 0 ? _c : DEFAULT_SPECS_ENDPOINT;
    return {
        name: "prototype-annotator-write-api",
        apply: "serve",
        configureServer: function (server) {
            var _this = this;
            var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
            var root = server.config.root;
            var annotationsPath = resolve(root, (_a = options.annotationsPath) !== null && _a !== void 0 ? _a : "prototype-annotator/annotations.json");
            var publicCopyPath = options.publicCopyPath === false
                ? null
                : resolve(root, (_b = options.publicCopyPath) !== null && _b !== void 0 ? _b : "public/prototype-annotator/annotations.json");
            var syncAssetsToPublic = (_c = options.syncAssetsToPublic) !== null && _c !== void 0 ? _c : true;
            var publicDir = (_d = options.publicDir) !== null && _d !== void 0 ? _d : "public";
            var publicDeployCopyPath = options.publicDeployCopyPath === false
                ? null
                : resolve(root, (_e = options.publicDeployCopyPath) !== null && _e !== void 0 ? _e : join(publicDir, "prototype-annotator/annotations.json"));
            var historyPath = resolve(root, "prototype-annotator/history.jsonl");
            var assetsDir = resolve(root, (_f = options.assetsDir) !== null && _f !== void 0 ? _f : "prototype-annotator/assets");
            var specsDir = resolve(root, (_g = options.specsDir) !== null && _g !== void 0 ? _g : "prototype-annotator/specs/current");
            var publicAssetsDir = syncAssetsToPublic
                ? resolve(root, (_h = options.publicAssetsDir) !== null && _h !== void 0 ? _h : join(publicDir, "prototype-annotator/assets"))
                : null;
            var syncSpecsToPublic = (_j = options.syncSpecsToPublic) !== null && _j !== void 0 ? _j : true;
            var publicSpecsDir = syncSpecsToPublic
                ? resolve(root, (_k = options.publicSpecsDir) !== null && _k !== void 0 ? _k : join(publicDir, "prototype-annotator/specs/current"))
                : null;
            var assetsRoot = resolve(assetsDir);
            var specsRoot = resolve(specsDir);
            server.middlewares.use(function (req, res, next) { return __awaiter(_this, void 0, void 0, function () {
                var pathname, rel, specPath, rel, assetPath, payload, _a, _b, error_1, ref, specPath, payload, _c, _d, specPath, markdown, error_2, payload, _e, _f, error_3;
                var _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u;
                return __generator(this, function (_v) {
                    switch (_v.label) {
                        case 0:
                            pathname = new URL((_g = req.url) !== null && _g !== void 0 ? _g : "", "http://localhost").pathname;
                            if (pathname.startsWith(SPEC_URL_PREFIX)) {
                                rel = pathname.slice(SPEC_URL_PREFIX.length);
                                specPath = resolve(specsRoot, rel);
                                if ((!specPath.startsWith(specsRoot + sep) && specPath !== specsRoot) || !existsSync(specPath)) {
                                    sendJson(res, 404, { ok: false, error: "Spec not found." });
                                    return [2 /*return*/];
                                }
                                res.statusCode = 200;
                                res.setHeader("Content-Type", markdownContentType());
                                res.setHeader("Cache-Control", "no-store, max-age=0");
                                res.end(readFileSync(specPath, "utf8"));
                                return [2 /*return*/];
                            }
                            if (pathname.startsWith(ASSET_URL_PREFIX)) {
                                rel = pathname.slice(ASSET_URL_PREFIX.length);
                                assetPath = resolve(assetsRoot, rel);
                                if ((!assetPath.startsWith(assetsRoot + sep) && assetPath !== assetsRoot) || !existsSync(assetPath)) {
                                    sendJson(res, 404, { ok: false, error: "Asset not found." });
                                    return [2 /*return*/];
                                }
                                res.statusCode = 200;
                                res.setHeader("Content-Type", imageContentType(assetPath));
                                res.setHeader("Cache-Control", "no-store, max-age=0");
                                res.end(readFileSync(assetPath));
                                return [2 /*return*/];
                            }
                            if (!(pathname === assetsEndpoint)) return [3 /*break*/, 5];
                            if (req.method !== "POST") {
                                sendJson(res, 405, { ok: false, error: "Only POST is supported." });
                                return [2 /*return*/];
                            }
                            _v.label = 1;
                        case 1:
                            _v.trys.push([1, 3, , 4]);
                            _b = (_a = JSON).parse;
                            return [4 /*yield*/, readRequestBody(req)];
                        case 2:
                            payload = _b.apply(_a, [_v.sent()]);
                            sendJson(res, 200, writeAsset(assetsDir, payload, publicAssetsDir));
                            return [3 /*break*/, 4];
                        case 3:
                            error_1 = _v.sent();
                            sendJson(res, 400, { ok: false, error: error_1 instanceof Error ? error_1.message : String(error_1) });
                            return [3 /*break*/, 4];
                        case 4: return [2 /*return*/];
                        case 5:
                            if (!(pathname === specsEndpoint)) return [3 /*break*/, 10];
                            if (req.method === "GET") {
                                try {
                                    ref = (_j = new URL((_h = req.url) !== null && _h !== void 0 ? _h : "", "http://localhost").searchParams.get("ref")) !== null && _j !== void 0 ? _j : "";
                                    specPath = resolveSpecPath(specsDir, ref);
                                    if (!existsSync(specPath)) {
                                        sendJson(res, 404, { ok: false, error: "Missing spec file: ".concat(specPath) });
                                        return [2 /*return*/];
                                    }
                                    sendJson(res, 200, {
                                        ok: true,
                                        ref: "prototype-annotator/specs/current/".concat(basename(specPath)),
                                        markdown: readFileSync(specPath, "utf8"),
                                    });
                                }
                                catch (error) {
                                    sendJson(res, 400, { ok: false, error: error instanceof Error ? error.message : String(error) });
                                }
                                return [2 /*return*/];
                            }
                            if (req.method !== "PUT") {
                                sendJson(res, 405, { ok: false, error: "Only GET and PUT are supported." });
                                return [2 /*return*/];
                            }
                            _v.label = 6;
                        case 6:
                            _v.trys.push([6, 8, , 9]);
                            _d = (_c = JSON).parse;
                            return [4 /*yield*/, readRequestBody(req)];
                        case 7:
                            payload = _d.apply(_c, [_v.sent()]);
                            specPath = resolveSpecPath(specsDir, (_k = payload === null || payload === void 0 ? void 0 : payload.ref) !== null && _k !== void 0 ? _k : "");
                            markdown = payload === null || payload === void 0 ? void 0 : payload.markdown;
                            if (typeof markdown !== "string") {
                                sendJson(res, 400, { ok: false, error: "Payload must include markdown." });
                                return [2 /*return*/];
                            }
                            writeTextAtomic(specPath, markdown);
                            if (publicSpecsDir)
                                writeTextAtomic(resolve(publicSpecsDir, basename(specPath)), markdown);
                            mkdirSync(dirname(historyPath), { recursive: true });
                            appendFileSync(historyPath, "".concat(JSON.stringify({
                                at: new Date().toISOString(),
                                action: "save-spec",
                                ref: "prototype-annotator/specs/current/".concat(basename(specPath)),
                                id: (_m = (_l = payload === null || payload === void 0 ? void 0 : payload.annotation) === null || _l === void 0 ? void 0 : _l.id) !== null && _m !== void 0 ? _m : null,
                                title: (_p = (_o = payload === null || payload === void 0 ? void 0 : payload.annotation) === null || _o === void 0 ? void 0 : _o.title) !== null && _p !== void 0 ? _p : null,
                            }), "\n"), "utf8");
                            sendJson(res, 200, {
                                ok: true,
                                ref: "prototype-annotator/specs/current/".concat(basename(specPath)),
                                specsPath: specPath,
                                publicSpecsDir: publicSpecsDir,
                            });
                            return [3 /*break*/, 9];
                        case 8:
                            error_2 = _v.sent();
                            sendJson(res, 500, { ok: false, error: error_2 instanceof Error ? error_2.message : String(error_2) });
                            return [3 /*break*/, 9];
                        case 9: return [2 /*return*/];
                        case 10:
                            if (pathname !== endpoint) {
                                next();
                                return [2 /*return*/];
                            }
                            if (req.method === "GET") {
                                if (!existsSync(annotationsPath)) {
                                    sendJson(res, 404, { ok: false, error: "Missing annotations file: ".concat(annotationsPath) });
                                    return [2 /*return*/];
                                }
                                res.statusCode = 200;
                                res.setHeader("Content-Type", "application/json; charset=utf-8");
                                res.end(readFileSync(annotationsPath, "utf8"));
                                return [2 /*return*/];
                            }
                            if (req.method !== "PUT") {
                                sendJson(res, 405, { ok: false, error: "Only GET and PUT are supported." });
                                return [2 /*return*/];
                            }
                            _v.label = 11;
                        case 11:
                            _v.trys.push([11, 13, , 14]);
                            _f = (_e = JSON).parse;
                            return [4 /*yield*/, readRequestBody(req)];
                        case 12:
                            payload = _f.apply(_e, [_v.sent()]);
                            if (!payload || !payload.data || !Array.isArray(payload.data.annotations)) {
                                sendJson(res, 400, { ok: false, error: "Payload must include data.annotations." });
                                return [2 /*return*/];
                            }
                            writeJsonAtomic(annotationsPath, payload.data);
                            if (publicCopyPath)
                                writeJsonAtomic(publicCopyPath, payload.data);
                            if (publicDeployCopyPath)
                                writeJsonAtomic(publicDeployCopyPath, payload.data);
                            mkdirSync(dirname(historyPath), { recursive: true });
                            appendFileSync(historyPath, "".concat(JSON.stringify({
                                at: new Date().toISOString(),
                                action: (_q = payload.action) !== null && _q !== void 0 ? _q : "save",
                                id: (_s = (_r = payload.annotation) === null || _r === void 0 ? void 0 : _r.id) !== null && _s !== void 0 ? _s : null,
                                title: (_u = (_t = payload.annotation) === null || _t === void 0 ? void 0 : _t.title) !== null && _u !== void 0 ? _u : null,
                            }), "\n"), "utf8");
                            sendJson(res, 200, {
                                ok: true,
                                annotationsPath: annotationsPath,
                                publicCopyPath: publicCopyPath,
                                publicDeployCopyPath: publicDeployCopyPath,
                                reportRefreshRequired: true,
                            });
                            return [3 /*break*/, 14];
                        case 13:
                            error_3 = _v.sent();
                            sendJson(res, 500, { ok: false, error: error_3 instanceof Error ? error_3.message : String(error_3) });
                            return [3 /*break*/, 14];
                        case 14: return [2 /*return*/];
                    }
                });
            }); });
        },
    };
}
export default prototypeAnnotatorWritePlugin;
