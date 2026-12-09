import { describe, expect, it } from "vitest";
import { homeWallets, moveItem, walletInsertion, walletPositionWrites, type Wallet } from "../src/app/model";

const w = (id: string, position: number, kind: Wallet["kind"] = "biasa"): Wallet =>
  ({ id, name: id, kind, currency: "IDR", openingMinor: 0, position, updatedAt: 0, deletedAt: null });

// Mirror of mobile/core/src/test/.../CategoriesTest.kt (WalletOrderTest).
describe("manual wallet order", () => {
  it("moves an item and writes only the positions that changed", () => {
    const list = [w("a", 0), w("b", 1), w("c", 2)];
    const moved = moveItem(list, 2, 0);
    expect(moved.map((x) => x.id)).toEqual(["c", "a", "b"]);
    expect(walletPositionWrites(moved).map((x) => [x.id, x.position])).toEqual([["c", 0], ["a", 1], ["b", 2]]);
    expect(moveItem(list, 1, 1)).toBe(list);
    expect(walletPositionWrites(list)).toEqual([]);
  });

  it("puts a new wallet above the first card and a new card last", () => {
    const live = [w("a", 0), w("k", 1, "kartu"), w("b", 2)];
    const { at, shifted } = walletInsertion(live, false);
    expect(at).toBe(1);
    expect(shifted.map((x) => [x.id, x.position])).toEqual([["k", 2], ["b", 3]]);
    expect(walletInsertion(live, true)).toEqual({ at: 3, shifted: [] });
    expect(walletInsertion([], false)).toEqual({ at: 0, shifted: [] });
  });

  it("shows the first non-card wallets in the user's order on the dashboard", () => {
    const ws = [w("i", 3, "investasi"), w("b", 2), w("k", 0, "kartu"), w("s", 1)];
    expect(homeWallets(ws, 2).map((x) => x.id)).toEqual(["s", "b"]);
  });
});
