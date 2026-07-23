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
  AmapMapProvider,
} = require("../server/dist/nest/maps/providers/amap-map.provider.js");
const provider = new AmapMapProvider();

const search = await provider.search({
  userId: 0,
  query: "故宫",
  language: "zh",
});
assert.equal(search.source, "amap");
assert.ok(search.places.length > 0, "AMap search returned no places");

const firstPlace = search.places[0];
assert.ok(
  firstPlace.provider_place_id,
  "AMap search result has no provider place ID",
);
assert.ok(
  Number.isFinite(firstPlace.lat),
  "AMap search result has no normalized latitude",
);
assert.ok(
  Number.isFinite(firstPlace.lng),
  "AMap search result has no normalized longitude",
);

const autocomplete = await provider.autocomplete({
  userId: 0,
  input: "故宫",
  language: "zh",
});
assert.equal(autocomplete.source, "amap");
assert.ok(
  autocomplete.suggestions.length > 0,
  "AMap autocomplete returned no suggestions",
);

const details = await provider.details({
  userId: 0,
  placeId: firstPlace.provider_place_id,
  language: "zh",
  expanded: true,
});
assert.ok(details.place, "AMap details returned no place");

const reverse = await provider.reverse({
  point: { lat: 39.908823, lng: 116.39747 },
  language: "zh",
});
assert.ok(reverse.address, "AMap reverse geocoding returned no address");

console.log(
  JSON.stringify(
    {
      provider: search.source,
      search: {
        count: search.places.length,
        first: {
          id: firstPlace.provider_place_id,
          name: firstPlace.name,
          lat: firstPlace.lat,
          lng: firstPlace.lng,
        },
      },
      autocomplete: {
        count: autocomplete.suggestions.length,
        first: autocomplete.suggestions[0].mainText,
      },
      details: {
        name: details.place.name,
        rating: details.place.rating,
      },
      reverse: {
        name: reverse.name,
        address: reverse.address,
      },
    },
    null,
    2,
  ),
);
