import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));

if (!process.env.AMAP_WEB_SERVICE_KEY) {
  try {
    loadEnvFile(`${repositoryRoot}/server/.env`);
  } catch {
    // The explicit error below is more useful than Node's missing-file error.
  }
}

assert.ok(
  process.env.AMAP_WEB_SERVICE_KEY?.trim(),
  "AMAP_WEB_SERVICE_KEY is required in server/.env or the process environment",
);

const require = createRequire(import.meta.url);
const {
  AmapRoutingProvider,
} = require("../server/dist/nest/maps/routing/amap-routing.provider.js");

const provider = new AmapRoutingProvider();
const waypoints = [
  { lat: 39.916345, lng: 116.397155 },
  { lat: 39.88218, lng: 116.406605 },
];
const profiles = ["driving", "walking", "cycling", "transit"];
const results = {};

for (const profile of profiles) {
  const route = await provider.route({ profile, waypoints });
  assert.equal(route.source, "amap", `${profile} did not use AMap`);
  assert.ok(route.coordinates.length >= 2, `${profile} returned no route geometry`);
  assert.equal(route.legs.length, 1, `${profile} returned an unexpected leg count`);
  assert.ok(route.distance > 0, `${profile} returned no distance`);
  assert.ok(route.duration > 0, `${profile} returned no duration`);
  for (const [lat, lng] of route.coordinates) {
    assert.ok(lat >= -90 && lat <= 90, `${profile} returned an invalid WGS-84 latitude`);
    assert.ok(lng >= -180 && lng <= 180, `${profile} returned an invalid WGS-84 longitude`);
  }
  results[profile] = {
    distance: Math.round(route.distance),
    duration: Math.round(route.duration),
    geometryPoints: route.coordinates.length,
  };
}

console.log(JSON.stringify({ provider: "amap", routes: results }, null, 2));
