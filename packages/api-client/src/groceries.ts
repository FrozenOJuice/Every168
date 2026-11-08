import type {
  GroceryList,
  GroceryListInput,
  GroceryGenerateInput,
  Page,
  PageQuery,
} from "@168hours/contracts";
import { body, query, writeHeaders, type Http } from "./http";
export function groceriesClient(http: Http) {
  return {
    getGroceryLists: (q: Partial<PageQuery> = {}) =>
      http<Page<GroceryList>>("/api/v1/grocery-lists" + query(q)),
    getGroceryList: (id: string) =>
      http<GroceryList>("/api/v1/grocery-lists/" + id),
    createGroceryList: (v: GroceryListInput, key?: string) =>
      http<GroceryList>("/api/v1/grocery-lists", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    generateGroceries: (v: GroceryGenerateInput, key?: string) =>
      http<GroceryList>("/api/v1/grocery-lists/from-plans", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    updateGroceryList: (
      id: string,
      v: GroceryListInput,
      version: number,
      key?: string,
    ) =>
      http<GroceryList>("/api/v1/grocery-lists/" + id, {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    deleteGroceryList: (id: string, version: number, key?: string) =>
      http<{ ok: true }>("/api/v1/grocery-lists/" + id, {
        method: "DELETE",
        headers: writeHeaders(key, version),
      }),
  };
}
