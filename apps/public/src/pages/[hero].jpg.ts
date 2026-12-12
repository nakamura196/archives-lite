// /hero.jpg: see lib/hero-route.ts.
import { heroRoute } from "../lib/hero-route.ts";
export const { getStaticPaths, GET } = heroRoute("jpg", "image/jpeg");
