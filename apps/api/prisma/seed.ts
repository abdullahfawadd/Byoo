import { db } from "../src/db.js";
import { seed } from "./fixtures.js";

try {await db.$transaction(seed,{timeout:120000});console.info("Synthetic Islamabad fixtures ready.");}
finally {await db.$disconnect();}
