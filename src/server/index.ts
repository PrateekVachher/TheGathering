import express from "express";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { Server } from "socket.io";
import { z } from "zod";
import { BlobStore, FileStore } from "./persistence";
import { RoomEngine, wireSchema, type Identity } from "./engine";
import { games } from "./registry";
import { pictures } from "./picture-bank";
import type { CommandResult, RoomView } from "../shared/types";
import { SpeechService, narration } from "./speech";
import { CopilotStoryService, StoryDirector } from "./story";
import { storyCue } from "../shared/story";
import { mafiaInstruction } from "../shared/mafia-instructions";
import {
  getFeudNarration,
  getFeudPromptId,
  parseFeudNarrationCue,
} from "../games/feud/audio/narration";
import { celebrityCredits, getCelebrityPhoto } from "../games/headsup/server";
import { getBuzzerPhoto } from "../games/buzzer/server";
import { BlobCameraStore, FileCameraStore } from "./camera-store";
import { CameraAlbum, cameraRouter, localCameraManagementHash } from "./camera";
import { SHARED_PARTY_CODE } from "../shared/party";
import { defaultGuests } from "../shared/people";

const app = express(),
  http = createServer(app),
  port = Number(process.env.PORT ?? 3001);
const bootId = crypto.randomUUID();
const engine = new RoomEngine(
  process.env.AZURE_STORAGE_ACCOUNT_URL
    ? new BlobStore(process.env.AZURE_STORAGE_ACCOUNT_URL)
    : new FileStore(),
  games,
  {
    storyAvailable: !!process.env.AZURE_STORY_ENDPOINT,
    storyModel: process.env.AZURE_STORY_MODEL ?? "gpt-5.6-luna",
  },
);
const speech = SpeechService.fromEnvironment();
const storyService = process.env.AZURE_STORY_ENDPOINT
  ? new CopilotStoryService(
      process.env.AZURE_STORY_ENDPOINT,
      process.env.AZURE_STORY_MODEL ?? "gpt-5.6-luna",
    )
  : null;
const director = storyService ? new StoryDirector(engine, storyService) : null;
const cameraHash =
  process.env.CAMERA_MANAGEMENT_KEY_HASH ??
  (process.env.AZURE_STORAGE_ACCOUNT_URL
    ? null
    : await localCameraManagementHash());
if (!cameraHash)
  throw new Error(
    "Set CAMERA_MANAGEMENT_KEY_HASH before deploying the shared camera.",
  );
const cameraAlbum = new CameraAlbum(
  process.env.AZURE_STORAGE_ACCOUNT_URL
    ? new BlobCameraStore(process.env.AZURE_STORAGE_ACCOUNT_URL)
    : new FileCameraStore(),
  cameraHash,
);
const sharedHostToken = createHmac("sha256", cameraHash)
  .update("the-gathering-shared-host-v1")
  .digest("base64url");
const sharedHostHash = createHash("sha256").update(sharedHostToken).digest();
let ready = false;
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "256kb" }));
const allowed = (origin: string | undefined, host: string | undefined) => {
  if (!origin) return true;
  try {
    return (
      new URL(origin).host === host ||
      (!process.env.NODE_ENV?.includes("production") &&
        ["http://localhost:5173", "http://127.0.0.1:5173"].includes(origin))
    );
  } catch {
    return false;
  }
};
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    !allowed(req.headers.origin, req.headers.host)
  ) {
    res.status(403).json({ error: "Requests must come from this app." });
    return;
  }
  next();
});
const rate = new Map<string, { count: number; until: number }>();
app.use("/api", (req, res, next) => {
  const reading = req.method === "GET" || req.method === "HEAD";
  const key = `${req.ip ?? "unknown"}:${reading ? "read" : "write"}`,
    now = Date.now(),
    entry = rate.get(key);
  if (!entry || entry.until < now)
    rate.set(key, { count: 1, until: now + 60000 });
  else if (++entry.count > (reading ? 600 : 120)) {
    res.setHeader(
      "Retry-After",
      String(Math.max(1, Math.ceil((entry.until - now) / 1000))),
    );
    res.status(429).json({ error: "Too many requests. Please wait a moment." });
    return;
  }
  if (rate.size > 1000)
    for (const [k, v] of rate) if (v.until < now) rate.delete(k);
  if (!ready) {
    res.status(503).json({
      error: "The playroom is restoring saved rooms. Try again shortly.",
    });
    return;
  }
  next();
});
app.get("/health", (_req, res) => {
  res
    .status(ready ? 200 : 503)
    .json({ status: ready ? "ready" : "restoring", bootId });
});
app.use("/api/camera", cameraRouter(cameraAlbum));
app.get("/api/party", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    code: SHARED_PARTY_CODE,
    development: process.env.NODE_ENV !== "production",
  });
});
app.post("/api/party/host", (req, res) => {
  const header = req.headers.authorization;
  const key = header?.startsWith("Bearer ") ? header.slice(7) : "";
  const isRecovery =
    key.length >= 32 &&
    key.length <= 200 &&
    timingSafeEqual(createHash("sha256").update(key).digest(), sharedHostHash);
  if (!isRecovery && !cameraAlbum.authorized(header)) {
    res.status(403).json({
      error: "Use the private host recovery key or the app management key.",
    });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.json({ code: SHARED_PARTY_CODE, token: sharedHostToken });
});
app.get("/api/credits", (_req, res) => {
  res.json([
    ...pictures.map(({ credit, source }, index) => ({
      id: String(index + 1),
      credit,
      source,
    })),
    ...celebrityCredits.map((photo, index) => ({
      id: `celebrity-${index + 1}`,
      credit: photo.credit,
      source: photo.source,
    })),
  ]);
});
app.get("/api/rooms/:code/speech", async (req, res) => {
  try {
    const room = engine.get(req.params.code.toUpperCase()),
      game = room.game;
    if (!game || !["mafia", "spelling", "feud"].includes(game.id)) {
      res.status(409).json({ error: "No narrated game is active." });
      return;
    }
    if (!speech) {
      res.status(503).json({
        error:
          "Azure voice is not configured. Continue with the on-screen instructions.",
      });
      return;
    }
    let phrase: string;
    if (game.id === "mafia") {
      const publicGame = engine.view(room.code, {
        role: "display",
        playerId: null,
      }).game;
      const key = publicGame?.data.narrationKey;
      if (typeof key !== "string")
        throw new Error("The active scene has no public narrator cue.");
      if (req.query.cue && req.query.cue !== key) {
        res.status(409).json({
          error:
            "The manor has moved to the next scene. Play the current narration.",
        });
        return;
      }
      if (!Object.hasOwn(narration, key))
        throw new Error("No narration is registered for this stage.");
      if (room.story.enabled) {
        if (
          !publicGame ||
          room.story.status !== "ready" ||
          room.story.key !== storyCue(publicGame)
        ) {
          res.status(409).json({
            error:
              "The AI storyteller is preparing this scene. Wait, retry the story, or explicitly turn off AI storytelling.",
          });
          return;
        }
        if (
          req.query.revision &&
          Number(req.query.revision) !== room.story.revision
        ) {
          res.status(409).json({
            error: "This story was rewritten. Play the latest narration.",
          });
          return;
        }
        phrase = `${mafiaInstruction(key)} ${room.story.text}`;
      } else phrase = narration[key]!;
    } else if (game.id === "feud") {
      const publicGame = engine.view(room.code, {
        role: "display",
        playerId: null,
      }).game!;
      if (
        typeof req.query.prompt !== "string" ||
        req.query.prompt !== getFeudPromptId(publicGame)
      ) {
        res.status(409).json({
          error: "The Feud board changed. Play the current question.",
        });
        return;
      }
      const cue = parseFeudNarrationCue(
        typeof req.query.cue === "string" ? req.query.cue : "question",
      );
      phrase = getFeudNarration(publicGame, cue);
    } else {
      if (typeof game.data.answer !== "string")
        throw new Error("The active spelling word is unavailable.");
      phrase = game.data.answer;
    }
    const audio = await speech.synthesize(
      phrase,
      game.id === "spelling"
        ? "word"
        : game.id === "feud"
          ? "feud"
          : "narration",
      game.id === "mafia" && room.story.enabled
        ? room.story.orchestration.voice
        : game.id === "feud"
          ? "bright"
          : "measured",
    );
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Speech-Provider", "Azure");
    res.setHeader("X-Provider", "Azure");
    res.type("audio/wav").send(audio);
  } catch (error) {
    console.error(
      "Azure speech synthesis failed",
      error instanceof Error ? error.message : error,
    );
    res.status(503).json({
      error:
        "Azure voice is temporarily unavailable. Retry narration or use the on-screen instructions.",
    });
  }
});
app.post("/api/rooms", async (_req, res, next) => {
  try {
    const data = z
      .object({
        names: z.array(z.string().trim().min(1).max(28)).max(12).default([]),
        demo: z.boolean().default(false),
        story: z.boolean().optional(),
        hostToken: z
          .string()
          .regex(/^[A-Za-z0-9_-]{32,100}$/)
          .optional(),
      })
      .parse(_req.body ?? {});
    if (process.env.NODE_ENV === "production" && !data.demo) {
      res
        .status(409)
        .json({
          error:
            "Everyone now shares one permanent party. Open the app home page; no new room is needed.",
        });
      return;
    }
    const created = await engine.create(
      data.names,
      data.demo,
      data.hostToken,
      data.story,
    );
    if (data.demo) director?.schedule(created.code);
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
});
app.get("/api/rooms/:code", (req, res, next) => {
  try {
    res.json(
      engine.view(req.params.code.toUpperCase(), {
        role: "display",
        playerId: null,
      }),
    );
  } catch (error) {
    next(error);
  }
});
app.post("/api/rooms/:code/join", async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().trim().min(1).max(28),
        playerId: z.string().optional(),
      })
      .parse(req.body as unknown);
    res.json(
      await engine.join(
        req.params.code.toUpperCase(),
        data.name,
        data.playerId,
      ),
    );
  } catch (error) {
    next(error);
  }
});
app.get("/api/rooms/:code/image", (req, res, next) => {
  try {
    const room = engine.get(req.params.code.toUpperCase()),
      game = room.game;
    if (!game || game.id !== "picture")
      throw new Error("No picture round is active.");
    const full = req.query.full === "1",
      revealed = ["reveal", "results"].includes(game.phase);
    if (full && !revealed) {
      res
        .status(403)
        .json({ error: "The full photo is hidden until the reveal." });
      return;
    }
    const picture = pictures.find((p) => p.id === game.data.pictureId);
    if (!picture) throw new Error("This round’s photo is unavailable.");
    res.setHeader("Cache-Control", "private, no-store");
    res
      .type("jpg")
      .sendFile(
        resolve(
          "assets",
          "game-images",
          `${picture.id}-${full ? "full" : "crop"}.jpg`,
        ),
      );
  } catch (error) {
    next(error);
  }
});
app.get("/api/rooms/:code/celebrity-photo", (req, res, next) => {
  try {
    const game = engine.get(req.params.code.toUpperCase()).game;
    if (!game || game.id !== "headsup") {
      res.status(409).json({ error: "No celebrity round is active." });
      return;
    }
    const prompt =
      typeof req.query.prompt === "string" ? req.query.prompt : undefined;
    const photo = getCelebrityPhoto(game, prompt);
    if (!photo) {
      res
        .status(404)
        .json({ error: "That photo is not part of this active round." });
      return;
    }
    res.setHeader("Cache-Control", "private, no-store");
    res.type("jpg").sendFile(photo.file);
  } catch (error) {
    next(error);
  }
});
app.get("/api/rooms/:code/buzzer-photo", (req, res, next) => {
  try {
    const game = engine.get(req.params.code.toUpperCase()).game;
    const question =
      typeof req.query.question === "string" ? req.query.question : "";
    const photo = game ? getBuzzerPhoto(game, question) : null;
    if (!photo) {
      res
        .status(404)
        .json({ error: "That photo is not part of this active question." });
      return;
    }
    res.setHeader("Cache-Control", "private, no-store");
    res.type("jpg").sendFile(photo);
  } catch (error) {
    next(error);
  }
});
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found." });
});
app.use(express.static(resolve("public")));
app.get("/audio/spelling/:file", (req, res) => {
  if (!/^[a-f0-9-]+\.wav$/.test(req.params.file)) {
    res.status(404).end();
    return;
  }
  res.sendFile(resolve("assets", "spelling", req.params.file));
});
app.use("/audio", (_req, res) => {
  res.status(404).end();
});
app.use(express.static(resolve("dist"), { index: false }));
app.use((req, res, next) => {
  if (req.method === "GET" && req.accepts("html"))
    res.sendFile(resolve("dist", "index.html"));
  else next();
});
app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    const message =
      error instanceof z.ZodError
        ? "Invalid request. Check the names and options you entered."
        : error instanceof Error
          ? error.message
          : "An unexpected server error occurred.";
    console.warn("HTTP request rejected:", message);
    res.status(400).json({ error: message });
  },
);
interface SocketData {
  code: string;
  token: string;
  role: string;
  identity: Identity;
  events: number;
  window: number;
}
interface ClientEvents {
  command: (value: unknown, reply: (result: CommandResult) => void) => void;
}
interface ServerEvents {
  state: (value: RoomView) => void;
  "room-error": (message: string) => void;
}
const io = new Server<
  ClientEvents,
  ServerEvents,
  Record<string, never>,
  SocketData
>(http, {
  maxHttpBufferSize: 262144,
  allowRequest: (req, done) =>
    done(null, allowed(req.headers.origin, req.headers.host)),
  connectionStateRecovery: {
    maxDisconnectionDuration: 120000,
    skipMiddlewares: false,
  },
});
const audioOwners = new Map<string, string>();
type RoomSocket = import("socket.io").Socket<
  ClientEvents,
  ServerEvents,
  Record<string, never>,
  SocketData
>;
function socketView(socket: RoomSocket, identity: Identity): RoomView {
  return {
    ...engine.view(socket.data.code, identity),
    connectionId: socket.id,
    audioOwnerId: audioOwners.get(socket.data.code) ?? null,
  };
}
io.use((socket, next) => {
  try {
    const auth = z
      .object({
        code: z.string().regex(/^[A-Z2-9]{5}$/),
        token: z.string().max(100).default(""),
        role: z.enum(["host", "player", "display"]),
      })
      .parse(socket.handshake.auth as unknown);
    socket.data = {
      ...auth,
      identity: engine.authorize(auth.code, auth.token, auth.role),
      events: 0,
      window: Date.now(),
    };
    if (
      process.env.NODE_ENV === "production" &&
      auth.code !== SHARED_PARTY_CODE &&
      !engine.get(auth.code).demo
    )
      throw new Error(
        "Everyone now shares one permanent party. Reload the app home page to reconnect.",
      );
    next();
  } catch (error) {
    next(
      new Error(error instanceof Error ? error.message : "Could not connect."),
    );
  }
});
function broadcast(code: string) {
  for (const socket of io.sockets.sockets.values())
    if (socket.data.code === code) {
      try {
        const identity = engine.authorize(
          code,
          socket.data.token,
          socket.data.role,
        );
        socket.data.identity = identity;
        socket.emit("state", socketView(socket, identity));
      } catch (error) {
        socket.emit(
          "room-error",
          error instanceof Error ? error.message : "Room unavailable",
        );
        socket.disconnect(true);
      }
    }
}
engine.onChange = (code) => {
  broadcast(code);
  director?.schedule(code);
};
io.on("connection", (socket) => {
  const { code } = socket.data;
  socket.emit("state", socketView(socket, socket.data.identity));
  void engine
    .connection(code, socket.data.identity.playerId, true)
    .catch((error) => console.error("Connection state save failed", error));
  socket.on("command", async (value, reply) => {
    const respond = (result: CommandResult) => {
      if (typeof reply === "function") reply(result);
    };
    try {
      if (Date.now() - socket.data.window > 10000) {
        socket.data.window = Date.now();
        socket.data.events = 0;
      }
      if (++socket.data.events > 200)
        throw new Error("Please slow down and try again.");
      const command = wireSchema.parse(value);
      const identity = engine.authorize(
        code,
        socket.data.token,
        socket.data.role,
      );
      if (
        command.type === "room.audioClaim" ||
        command.type === "room.audioRelease"
      ) {
        if (identity.role === "player")
          throw new Error("Enable room audio on the TV or host screen.");
        if (command.type === "room.audioClaim")
          audioOwners.set(code, socket.id);
        else if (audioOwners.get(code) === socket.id) audioOwners.delete(code);
        broadcast(code);
        respond({ ok: true });
        return;
      }
      if (identity.role === "display")
        throw new Error("Use the private host or player screen to play.");
      await engine.command(code, identity, command);
      respond({ ok: true });
    } catch (error) {
      const message =
        error instanceof z.ZodError
          ? "That game action was not valid."
          : error instanceof Error
            ? error.message
            : "Could not complete the action.";
      console.warn("Game action rejected", code, message);
      respond({ ok: false, error: message });
    }
  });
  socket.on("disconnect", () => {
    if (audioOwners.get(code) === socket.id) {
      audioOwners.delete(code);
      broadcast(code);
    }
    const id = socket.data.identity.playerId;
    if (
      ![...io.sockets.sockets.values()].some(
        (s) =>
          s.id !== socket.id &&
          s.data.code === code &&
          s.data.identity.playerId === id,
      )
    )
      void engine
        .connection(code, id, false)
        .catch((error) => console.error("Disconnect save failed", error));
  });
});
await engine.init();
await engine.ensureSharedParty(defaultGuests, sharedHostToken);
await cameraAlbum.init();
for (const [code, room] of engine.rooms)
  if (
    process.env.NODE_ENV !== "production" ||
    code === SHARED_PARTY_CODE ||
    room.demo
  )
    director?.schedule(code);
ready = true;
const timer = setInterval(() => {
  void engine
    .tick()
    .catch((error) => console.error("Room timer failed", error));
}, 500);
http.listen(port, "0.0.0.0", () =>
  console.log(
    `Thanksgiving Playroom ready on port ${port} (PID ${process.pid})`,
  ),
);
async function shutdown() {
  clearInterval(timer);
  director?.stop();
  if (storyService) await storyService.stop();
  io.close();
  http.close(() => process.exit(0));
}
process.on("SIGTERM", () => {
  void shutdown();
});
process.on("SIGINT", () => {
  void shutdown();
});
