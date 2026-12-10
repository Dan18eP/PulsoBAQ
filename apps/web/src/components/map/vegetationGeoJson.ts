import {
  buildUrbanSceneData,
  type VegetationPartProperties,
} from "./urbanSceneGenerator.ts";

export type VegetationProperties = VegetationPartProperties;

const SCENE = buildUrbanSceneData();

export const BARRANQUILLA_VEGETATION_GEOJSON = SCENE.vegetation;
