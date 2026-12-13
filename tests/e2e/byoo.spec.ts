import { randomInt, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import type { Dispute, Order, Pool } from "@byoo/contracts";

const api = "http://localhost:4000/v1";
const operations = "http://localhost:3001";
const otpCode = process.env.OTP_DEMO_CODE ?? "123456";
const lbiEmail = process.env.LBI_DEMO_EMAIL ?? "lbi@byoo.test";
const platformEmail = process.env.ADMIN_DEMO_EMAIL ?? "platform@byoo.test";
const uid = () => randomUUID();

async function signIn(request: APIRequestContext, email: string): Promise<string> {
  const requestOtp = await request.post(api + "/auth/request-otp", {data: {email}});
  expect(requestOtp.ok(), await requestOtp.text()).toBeTruthy();
  const {challengeId} = await requestOtp.json();
  const verify = await request.post(api + "/auth/verify-otp", {data:{email, challengeId, otp:otpCode, client:"mobile"}});
  expect(verify.ok(),await verify.text()).toBeTruthy();
  return (await verify.json()).accessToken;
}
async function call<T>(request: APIRequestContext, path: string, token: string, data?:object): Promise<T> {
  const result = await request.fetch(api + path, {
    method: data ? "POST" : "GET",
    headers:{Authorization:"Bearer " + token, "Idempotency-Key":uid()},
    ...(data ? { data } : {}),
  });
  expect(result.ok(), await result.text()).toBeTruthy();
  return result.json() as Promise<T>;
}

async function browserSignIn(page: Page, email: string) {
  if(!page.url().startsWith(operations)){
    await page.getByRole("button",{name:"Continue with email"}).click();
    await page.getByRole("button",{name:"Email code",exact:true}).click();
  }
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button",{name:"Send code"}).click();
  await page.getByLabel("Verification code").fill(otpCode);
  await page.getByRole("button",{name:"Verify code"}).click();
}

test("landing, catalog and the Islamabad map stay usable across desktop and mobile", async ({page})=>{
  await page.goto("/");
  await expect(page.getByRole("heading",{name:/one street\.\s*one basket\./i})).toBeVisible();
  await expect(page.getByText("Rs 680 saved",{exact:true})).toBeVisible();
  await expect(page.getByText("Loading neighborhood pools…")).toHaveCount(0);
  const preview = page.getByRole("group", {name:"Preview discovery radius"});
  const model = page.getByRole("img", {name:/illustrated neighborhood/i});
  await expect(model).toHaveCSS("opacity", "1");
  await expect(preview.getByRole("button",{name:"2.5 km"})).toHaveAttribute("aria-pressed","true");
  await preview.getByRole("button",{name:"10 km",exact:true}).click();
  await expect(model).toHaveAccessibleName(/10 km/);
  await expect(preview.getByRole("button",{name:"10 km",exact:true})).toHaveAttribute("aria-pressed","true");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({path:"artifacts/qa/web-landing-desktop.png",fullPage:true});
  await page.getByRole("link",{name:"Find a pool"}).first().click();
  await expect(page.getByRole("heading",{name:"Buy with your neighborhood."})).toBeVisible();
  const oil=page.getByRole("button",{name:/pure cooking oil.*g-9/i});
  await expect(oil).toBeVisible();
  await oil.click();
  await expect(oil).toHaveAttribute("aria-pressed","true");
  await expect(page.locator(".leaflet-marker-icon.selected")).toHaveCount(1);
  await expect(page.getByRole("heading",{name:"Pure Cooking Oil",exact:true})).toBeVisible();
  await page.screenshot({path:"artifacts/qa/web-explorer-desktop.png",fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.goto("/catalog");
  await page.getByRole("searchbox",{name:/search products/i}).fill("Chana");
  await expect(page.getByRole("heading",{name:/Chana Daal/})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({path:"artifacts/qa/web-catalog-mobile.png",fullPage:true});
});

test("sandbox unavailable at checkout and historical LBI fulfilment", async ({page,request,browser})=>{
  const publicPools = await request.get(api + "/pools/nearby?sector=G-9&q=RICE-5KG");
  const pool = (await publicPools.json() as Pool[]).find(item=>item.sector==="G-9" && item.currentQuantity===38);
  expect(pool,"Use a fresh seeded database for the end-to-end rice fixture.").toBeDefined();
  const poolId=pool!.id;
  const email = "shopper-" + randomInt(1_000_000, 10_000_000) + "@byoo.test";
  await page.goto("/sign-in?next=" + encodeURIComponent("/pool/" + poolId));
  await browserSignIn(page,email);
  await page.getByLabel("Full name").fill("Playwright household");
  await page.getByRole("button",{name:"Save profile"}).click();
  await expect(page.getByRole("heading",{name:"Super Kernel Basmati Rice",exact:true})).toBeVisible();
  await page.getByRole("spinbutton",{name:"Quantity"}).fill("2");
  await page.getByRole("button",{name:"Pledge 2 units"}).click();
  await expect(page.getByRole("heading",{name:"Stripe sandbox"})).toBeVisible();
  const checkoutUrl=page.url();
  await page.goto("/pool/"+poolId);
  await expect(page.getByText("Already joined",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:/^Pledge \d+ units?$/})).toHaveCount(0);
  await page.getByRole("link",{name:"Continue checkout"}).click();
  await expect(page).toHaveURL(checkoutUrl);
  await page.getByRole("button",{name:"Pay with Stripe · Test"}).click();
  await expect(page.getByRole("alert").filter({hasText:"Stripe sandbox is unavailable"})).toBeVisible();
  await page.screenshot({path:"artifacts/qa/web-checkout.png",fullPage:true});
  const orderId=page.url().split("/").pop()!;

  const households = [await signIn(request,"household-101@byoo.test"), await signIn(request,"household-102@byoo.test")];
  const householdOrders = [];
  for (const token of households) {
    const history=await call<Order[]>(request,"/pools/mine",token);
    const order=history.find(row=>row.pool.id===poolId);
    expect(order).toBeDefined();

    householdOrders.push({token,id:order!.id});
  }
  // Continue the historical fulfilment scenario only in the isolated CI database.
  const {execFileSync}=await import("node:child_process");
  execFileSync(process.execPath,["node_modules/tsx/dist/cli.mjs","test/legacy-e2e.ts",orderId,...householdOrders.map(o=>o.id)],{cwd:"apps/api"});
  const lbiContext=await browser.newContext();
  const lbiPage=await lbiContext.newPage();
  await lbiPage.goto(operations);
  await browserSignIn(lbiPage,lbiEmail);
  const review=lbiPage.locator(`.queue-record[data-pool-id="${poolId}"]`);
  await expect(review).toBeVisible();
  await lbiPage.screenshot({path:"artifacts/qa/lbi-approval.png",fullPage:true});
  await review.getByRole("button",{name:"Approve pool"}).click();
  await expect(review).toHaveCount(0);
  await lbiPage.getByRole("button",{name:"Fulfillment",exact:true}).click();
  const shipment=lbiPage.locator(`[data-pool-id="${poolId}"]`);
  await shipment.locator(".shipment-toggle").click();
  await shipment.getByRole("button",{name:"Confirm purchase order"}).click();
  await shipment.getByRole("button",{name:"Simulate dispatch"}).click();
  await shipment.getByLabel("Packaging intact").check();
  await shipment.getByLabel("Seal verified").check();
  await shipment.getByLabel("Quantity matches the manifest").check();
  await shipment.getByLabel("Units inspected").fill("39");
  await expect(shipment.getByRole("button",{name:"Record inspection"})).toBeDisabled();
  await shipment.getByLabel("Units inspected").fill("40");
  await lbiPage.screenshot({path:"artifacts/qa/lbi-hub-inspection.png",fullPage:true});
  await shipment.getByRole("button",{name:"Record inspection"}).click();
  await expect(lbiPage.getByText(/passed inspection and is ready for collection/i)).toBeVisible();
  await page.goto("/activity");
  await expect(page.getByText("Ready for collection",{exact:true})).toBeVisible();
  await page.goto("/my-pools");
  await page.getByRole("button",{name:"Reveal collection code"}).click();
  await expect(page.locator(".code")).toHaveText(/^\d{4}$/);
  const code = (await page.locator(".code").innerText()).trim();
  await page.screenshot({path:"artifacts/qa/web-handover.png",fullPage:true,mask:[page.locator(".code")]});
  await page.getByRole("button",{name:"Hide collection code"}).click();
  await expect(page.locator(".code")).toHaveCount(0);

  await page.goto("/dispute/"+orderId);
  await page.getByLabel("Issue category").selectOption("QUANTITY_MISMATCH");
  await page.getByLabel("Description").fill("One of two simulated rice packs needs review.");
  await page.getByRole("button",{name:"Submit dispute"}).click();
  await expect(page.getByText("One of two simulated rice packs needs review.")).toBeVisible();
  const platformContext=await browser.newContext();
  const platformPage=await platformContext.newPage();
  await platformPage.goto(operations);
  await browserSignIn(platformPage,platformEmail);
  await expect(platformPage.getByRole("button",{name:"Dispute queue",exact:true})).toBeVisible();
  await platformPage.screenshot({path:"artifacts/qa/admin-dashboard.png",fullPage:true});
  await platformPage.getByRole("button",{name:"Dispute queue",exact:true}).click();
  const response=await platformContext.request.get(operations + "/api/v1/admin/disputes");
  expect(response.ok(),await response.text()).toBeTruthy();
  const dispute=(await response.json() as Dispute[]).find(row=>row.orderId===orderId);
  expect(dispute).toBeDefined();
  const casePanel=platformPage.locator(`[data-dispute-id="${dispute!.id}"]`);
  await casePanel.locator("summary").click();
  await casePanel.getByLabel("Review notes").fill("Verified quantity against the simulated order.");
  await casePanel.getByRole("button",{name:"Start review"}).click();
  const resolution=casePanel.getByRole("combobox",{name:"Resolution",exact:true});
  await expect(resolution).toBeVisible();
  await resolution.selectOption("PARTIAL_REFUND");
  await casePanel.getByLabel("Affected units").fill("1");
  await casePanel.getByLabel("Resolution notes").fill("Refund one pack.");
  await casePanel.getByRole("button",{name:"Resolve dispute"}).click();
  await expect(casePanel).toContainText(/resolved/i);

  async function collect(id:string,pass:string) {
    const row=shipment.locator(`[data-order-id="${id}"]`);
    await row.getByLabel(/four-digit pickup pass/i).fill(pass);
    await row.getByRole("button",{name:"Verify pass"}).click();
    await expect(row).toContainText(/collected/i);
  }
  await collect(orderId,code);
  for (const household of householdOrders) {
    const pass=await call<{code:string}>(request,"/orders/"+household.id+"/handover",household.token);
    await collect(household.id,pass.code);
  }
  const completed=await (await request.get(api+"/pools/"+poolId)).json() as Pool;
  expect(completed.status).toBe("COMPLETED");
  const ledger=await (await platformContext.request.get(operations+"/api/v1/admin/ledger")).json() as {totals:{residual:number}};
  expect(ledger.totals.residual).toBe(0);
  await page.goto("/transactions");
  await expect(page.getByText(/Historical demo/i)).toBeVisible();
  await lbiContext.close();
  await platformContext.close();
});
