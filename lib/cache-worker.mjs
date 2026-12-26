// Keep SQLite iteration and price matching off the plugin host's event loop.
import { parentPort, workerData } from "node:worker_threads";
import { defaultReadCacheTelemetry } from "./tokemon-data.mjs";

const { dbPath, options } = workerData;
parentPort.postMessage(await defaultReadCacheTelemetry(dbPath, options));
