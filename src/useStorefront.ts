import { useCallback, useEffect, useState } from "react";
import { hasDuty, type Account } from "./accounts";
import { isShopOrderNews, type ShopCategory, type ShopItem, type ShopOrder } from "./proShop";
import type { Storefront } from "./storefronts";
import type { StorefrontStore } from "./storefrontStore";

/**
 * One storefront's sections, items, and orders, kept up to date for the signed-in account: members see everything on
 * offer and their own orders; the staff who run it see the last week's orders. The first time its staff find it never
 * set up, its starting sections load by themselves.
 */
export function useStorefront(store: StorefrontStore, storefront: Storefront, account: Account, since: string) {
  const isStaff = hasDuty(account, storefront.duty);
  const uses = account.role === "member" || isStaff;
  const [categories, setCategories] = useState<ShopCategory[] | null>(null);
  const [items, setItems] = useState<ShopItem[] | null>(null);
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uses) {
      return;
    }
    const stops = [store.subscribeCategories(setCategories, setError), store.subscribeItems(setItems, setError)];
    if (storefront.ordering) {
      stops.push(store.subscribeOrders(account, since, setOrders, setError));
    }
    return () => stops.forEach((stop) => stop());
  }, [store, storefront.ordering, account, since, uses]);

  const isEmpty = categories !== null && categories.length === 0;
  useEffect(() => {
    if (isStaff && isEmpty) {
      void store.setUpOnce(storefront.startingCategories, storefront.startingItems);
    }
  }, [store, storefront.startingCategories, storefront.startingItems, isStaff, isEmpty]);

  const markSeen = useCallback(
    // If this fails, the order just stays on the bell until next time.
    (order: ShopOrder) => void store.markSeen(order).catch(() => {}),
    [store],
  );

  // Orders the bell counts: new ones for staff, ready or delivered ones for the member.
  const news = (orders ?? []).filter((order) => (isStaff ? order.status === "placed" : isShopOrderNews(order)));
  // Still loading orders (or failed to): alerts wait until each storefront that takes orders has answered.
  const ordersPending = storefront.ordering && uses && orders === null && error === null;

  return { isStaff, uses, categories, items, orders, error, markSeen, news, ordersPending };
}
