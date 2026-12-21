import test from "node:test";
import assert from "node:assert/strict";
import { poolForecast } from "../src/views.js";

test("pool forecast requires a fresh matching snapshot and identifies fallback estimates",()=>{
  const now=Date.now();
  const p={lastEvaluation:new Date(now),status:"FORMING",expiresAt:new Date(now+3600_000),
    createdAt:new Date(now-3600_000),forecastModel:"xgb-isb-v3",forecastQuantity:3,quantity:3,
    healthScore:64,forecastReasons:["Pledge pace"]} as Parameters<typeof poolForecast>[0];
  assert.equal(poolForecast(p,now)?.probability,0.64);
  assert.equal(poolForecast(p,now)?.early,true);
  assert.equal(poolForecast({...p,forecastModel:"rules-fallback-v1"},now)?.fallback,true);
  assert.equal(poolForecast({...p,forecastModel:null,expiresAt:new Date(now+5*3600_000)},now),null);
  assert.equal(poolForecast({...p,quantity:4},now),null);
  assert.equal(poolForecast({...p,status:"THRESHOLD_MET"},now),null);
  assert.equal(poolForecast(p,now+16*60_000),null);
});
