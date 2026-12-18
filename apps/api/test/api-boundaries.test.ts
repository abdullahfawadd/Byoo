import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { ml } from "../src/ai.js";
import { allowedOrigins, cookies } from "../src/auth.js";

function environment(t:TestContext,values:Record<string,string|undefined>) {
  const previous = Object.entries(values).map(([key,value])=>{
    const old = process.env[key];
    if(value === undefined) delete process.env[key];
    else process.env[key] = value;
    return [key,old] as const;
  });
  t.after(()=>{
    for (const [key,value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test("production browser origins use exact HTTPS origins from configuration", t => {
  environment(t,{NODE_ENV:"production",TRUSTED_ORIGINS:"https://byoo.example, https://ops.example, http://localhost:3000, https://example.net/path, *"});
  assert.deepEqual(allowedOrigins(),["https://byoo.example","https://ops.example"]);
});

test("the model client uses fixed endpoints, encodes filters and disables redirects",async t=>{
  environment(t,{NODE_ENV:"production",ML_URL:"https://inference.example"});
  const fetchModel=t.mock.method(globalThis,"fetch",async (input:URL,options:RequestInit)=>{
    assert.equal(input.origin,"https://inference.example");
    assert.equal(input.pathname,"/v1/ai/hot-opportunities");
    assert.deepEqual([...input.searchParams],[["sector","Sector A & B"],["limit","4"]]);
    assert.equal(options.redirect,"error");
    return Response.json([]);
  });
  assert.deepEqual(await ml("hot-opportunities",undefined,{sector:"Sector A & B",limit:4}),[]);
  assert.equal(fetchModel.mock.callCount(),1);
});

test("the production model client rejects an invalid configured origin before sending credentials",async t=>{
  environment(t,{NODE_ENV:"production",ML_URL:"http://localhost:8000",ML_HOSTPORT:undefined});
  const fetchModel=t.mock.method(globalThis,"fetch",async()=>Response.json([]));
  await assert.rejects(ml("metrics"),/Use HTTPS/);
  assert.equal(fetchModel.mock.callCount(),0);
});

test("keeps provider cookie padding and adjacent Byoo cookies intact", () => {
  assert.deepEqual(cookies({headers:{cookie:"byoo_csrf=abc; provider=signed+value==; invalid; other=a%3D"}}),
    {byoo_csrf:"abc", provider:"signed+value==", other:"a%3D"});
});
