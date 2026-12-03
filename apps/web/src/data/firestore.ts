import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";

import {
  changeMemberRole,
  createMemberDocument,
  createStoreDocument,
  createStoreProduct,
  upcastMember,
  upcastProduct,
  upcastStore,
  updateStoreProduct,
  type MemberRole,
  type ProductInput,
} from "@refiner/contract";

import { getFirebase } from "../lib/firebase";
import {
  byExpiry,
  type Member,
  type Product,
  type ShopRepository,
  type Store,
} from "./types";

const STORES = "stores";
const MEMBERS = "members";
const PRODUCTS = "products";

function nowIso(): string {
  return new Date().toISOString();
}

function storeRef(storeId: string) {
  return doc(getFirebase().db, STORES, storeId);
}

function membersRef(storeId: string) {
  return collection(getFirebase().db, STORES, storeId, MEMBERS);
}

function productsRef(storeId: string) {
  return collection(getFirebase().db, STORES, storeId, PRODUCTS);
}

/**
 * Firestore adapter for the tenant model.
 *
 * Every read is validated by the contract (`upcastStore`, `upcastMember`,
 * `upcastProduct`). A document that fails validation throws instead of being
 * dropped: a shelf line quietly disappearing makes the count on screen wrong,
 * and a wrong count is worse than a visible error.
 */
export function createFirestoreRepository(): ShopRepository {
  return {
    kind: "firestore",

    async listStores(uid) {
      const { db } = getFirebase();

      const owned = await getDocs(
        query(collection(db, STORES), where("ownerId", "==", uid)),
      );

      // Memberships the user holds elsewhere. Requires the collection-group
      // index on members.uid in firestore.indexes.json.
      const memberships = await getDocs(
        query(collectionGroup(db, MEMBERS), where("uid", "==", uid)),
      );

      const storeIds = new Set<string>(owned.docs.map((entry) => entry.id));
      for (const membership of memberships.docs) {
        const parent = membership.ref.parent.parent;
        if (parent) storeIds.add(parent.id);
      }

      const stores = await Promise.all(
        [...storeIds].map(async (storeId) => {
          const snapshot = await getDoc(doc(db, STORES, storeId));
          if (!snapshot.exists()) return null;
          return { ...upcastStore(snapshot.data()), id: snapshot.id } satisfies Store;
        }),
      );

      return stores
        .filter((store): store is Store => store !== null)
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    async createStore(uid, name) {
      const { db } = getFirebase();
      const document = createStoreDocument({ name }, { ownerId: uid, now: nowIso() });
      const created = await addDoc(collection(db, STORES), document);
      return { ...document, id: created.id };
    },

    watchStore(storeId, onData, onError) {
      return onSnapshot(
        storeRef(storeId),
        (snapshot) => {
          if (!snapshot.exists()) {
            onData(null);
            return;
          }
          try {
            onData({ ...upcastStore(snapshot.data()), id: snapshot.id });
          } catch (error) {
            onError(error instanceof Error ? error : new Error("Unreadable store."));
          }
        },
        (error) => onError(error),
      );
    },

    watchMembers(storeId, onData, onError) {
      return onSnapshot(
        membersRef(storeId),
        (snapshot) => {
          try {
            const members = snapshot.docs.map((entry) => ({
              ...upcastMember(entry.data()),
              id: entry.id,
            }));
            onData(members.sort((a, b) => a.role.localeCompare(b.role)));
          } catch (error) {
            onError(error instanceof Error ? error : new Error("Unreadable member."));
          }
        },
        (error) => onError(error),
      );
    },

    watchProducts(storeId, onData, onError) {
      return onSnapshot(
        query(productsRef(storeId), orderBy("expiry", "asc")),
        (snapshot) => {
          try {
            const products = snapshot.docs.map((entry) => ({
              ...upcastProduct(entry.data()),
              id: entry.id,
            }));
            onData(products.sort(byExpiry));
          } catch (error) {
            onError(error instanceof Error ? error : new Error("Unreadable product."));
          }
        },
        (error) => onError(error),
      );
    },

    async addMember(storeId, uid, role: MemberRole, addedBy) {
      const document = createMemberDocument({ uid, role }, { addedBy, now: nowIso() });
      // setDoc with the uid as the id: rules require memberId === uid, so
      // adding the same person twice is an update, not a duplicate.
      await setDoc(doc(membersRef(storeId), uid), document);
    },

    async setMemberRole(storeId, member, role) {
      await updateDoc(
        doc(membersRef(storeId), member.id),
        changeMemberRole(member, role, { now: nowIso() }),
      );
    },

    async removeMember(storeId, member) {
      await deleteDoc(doc(membersRef(storeId), member.id));
    },

    async createProduct(storeId, createdBy, input: ProductInput) {
      await addDoc(
        productsRef(storeId),
        createStoreProduct(input, { createdBy, now: nowIso() }),
      );
    },

    async updateProduct(storeId, product, input: ProductInput) {
      await updateDoc(
        doc(productsRef(storeId), product.id),
        updateStoreProduct(product, input, { now: nowIso() }),
      );
    },

    async removeProduct(storeId, product) {
      await deleteDoc(doc(productsRef(storeId), product.id));
    },
  };
}
