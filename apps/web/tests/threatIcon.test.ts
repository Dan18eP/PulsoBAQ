import assert from "node:assert/strict";
import { test } from "node:test";
import { threatVisual } from "../src/components/ui/iconBadgeTokens.ts";

test("threatVisual asigna icono y tono por amenaza", () => {
  assert.deepEqual(threatVisual("inundacion"), { icon: "droplets", tone: "sky", label: "Inundación" });
  assert.equal(threatVisual("deslizamiento").icon, "mountain");
  assert.equal(threatVisual("incendio_forestal").tone, "red");
  assert.equal(threatVisual("otro").icon, "alertTriangle");
});
