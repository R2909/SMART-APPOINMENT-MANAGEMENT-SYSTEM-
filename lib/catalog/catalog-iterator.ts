/**
 * GoF Iterator: walks a catalog composite tree without exposing its internal
 * structure. Each iterator hides the traversal algorithm behind `next()`.
 * Unlike Visitor it performs no type-specific operation via double dispatch,
 * and unlike Strategy the aggregate (iterator) owns the traversal state rather
 * than swapping a separate algorithm object.
 */

import type { CatalogComponent } from "@/lib/catalog/catalog-composite";

export type CatalogTraversal = "depth-first" | "breadth-first";

export interface CatalogVisit {
  readonly component: CatalogComponent;
  readonly depth: number;
  readonly parentId: string | null;
}

function visitOf(
  component: CatalogComponent,
  depth: number,
  parentId: string | null,
): CatalogVisit {
  return { component, depth, parentId };
}

/**
 * Single-pass, non-recursive tree iterator.
 *
 * Depth-first is pre-order with children visited in array order; breadth-first
 * is level order. Roots are at depth 0 with `parentId: null`. This iterator is
 * its own iterable and is consumed in one pass: iterating the same instance a
 * second time yields nothing.
 *
 * Cycle safety: a `Set` of component instances (object identity) guards every
 * enqueue, so a malformed/cyclic graph cannot loop forever. A component shared
 * between two parents (or repeated in `roots`) is visited once — on first
 * encounter, in traversal order.
 */
export class CatalogTreeIterator implements Iterator<CatalogVisit> {
  private readonly pending: CatalogVisit[] = [];
  private readonly seen = new Set<CatalogComponent>();
  private head = 0;
  private readonly order: CatalogTraversal;

  constructor(
    roots: readonly CatalogComponent[],
    order: CatalogTraversal = "depth-first",
  ) {
    this.order = order;
    const accepted: CatalogComponent[] = [];
    for (const root of roots) {
      if (this.seen.has(root)) continue;
      this.seen.add(root);
      accepted.push(root);
    }
    if (order === "breadth-first") {
      for (const root of accepted) {
        this.pending.push(visitOf(root, 0, null));
      }
    } else {
      // Push roots reversed so popping visits them in array order.
      for (let index = accepted.length - 1; index >= 0; index -= 1) {
        this.pending.push(visitOf(accepted[index], 0, null));
      }
    }
  }

  next(): IteratorResult<CatalogVisit> {
    if (this.order === "breadth-first") {
      if (this.head >= this.pending.length) {
        return { done: true, value: undefined };
      }
      const visit = this.pending[this.head];
      this.head += 1;
      this.enqueueChildren(visit, false);
      return { done: false, value: visit };
    }

    const visit = this.pending.pop();
    if (!visit) {
      return { done: true, value: undefined };
    }
    this.enqueueChildren(visit, true);
    return { done: false, value: visit };
  }

  [Symbol.iterator](): CatalogTreeIterator {
    return this;
  }

  private enqueueChildren(visit: CatalogVisit, reversed: boolean): void {
    // Filter in forward order so duplicates keep their first occurrence.
    const accepted: CatalogComponent[] = [];
    for (const child of visit.component.children()) {
      if (this.seen.has(child)) continue;
      this.seen.add(child);
      accepted.push(child);
    }
    if (reversed) {
      // Push reversed so the first child is popped first (pre-order).
      for (let index = accepted.length - 1; index >= 0; index -= 1) {
        this.pending.push(
          visitOf(accepted[index], visit.depth + 1, visit.component.id),
        );
      }
      return;
    }
    for (const child of accepted) {
      this.pending.push(
        visitOf(child, visit.depth + 1, visit.component.id),
      );
    }
  }
}

/**
 * Returns a re-iterable view over the tree: each `for..of` (or spread) gets a
 * fresh {@link CatalogTreeIterator}, so the same walk can be traversed again.
 */
export function walkCatalogTree(
  roots: readonly CatalogComponent[],
  order: CatalogTraversal = "depth-first",
): Iterable<CatalogVisit> {
  return {
    [Symbol.iterator](): Iterator<CatalogVisit> {
      return new CatalogTreeIterator(roots, order);
    },
  };
}
