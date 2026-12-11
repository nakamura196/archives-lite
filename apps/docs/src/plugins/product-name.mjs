// Remark plugin: replaces %%PRODUCT%% in text, inline code and code blocks with the product name.
import { PRODUCT_NAME } from "../site.config.ts";

export function productName() {
  const walk = (node) => {
    if (typeof node.value === "string") node.value = node.value.replaceAll("%%PRODUCT%%", PRODUCT_NAME);
    if (node.type === "link" && node.url) node.url = node.url.replaceAll("%%PRODUCT%%", PRODUCT_NAME);
    if (node.children) node.children.forEach(walk);
  };
  return (tree) => walk(tree);
}
