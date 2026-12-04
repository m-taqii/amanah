/**
 * Binary Min-Heap backed by a contiguous array.
 * Insertion and extraction run in O(log n); peek runs in O(1).
 */
export class MinHeap {
  #heap = [];
  #compare;

  /**
   * @param {(a: any, b: any) => number} compare Comparator returning < 0 when a has higher priority than b.
   */
  constructor(compare = (a, b) => a - b) {
    this.#compare = compare;
  }

  get size() {
    return this.#heap.length;
  }

  isEmpty() {
    return this.#heap.length === 0;
  }

  peek() {
    return this.#heap[0] ?? null;
  }

  push(value) {
    this.#heap.push(value);
    this.#siftUp(this.#heap.length - 1);
  }

  pop() {
    if (this.#heap.length === 0) return null;
    if (this.#heap.length === 1) return this.#heap.pop();

    const root = this.#heap[0];
    this.#heap[0] = this.#heap.pop();
    this.#siftDown(0);
    return root;
  }

  /**
   * Build heap in O(n) via Floyd's algorithm and extract sorted elements in O(n log n).
   */
  static sort(items, compare) {
    const heap = new MinHeap(compare);
    heap.#heap = items.slice();

    for (let i = Math.floor(heap.#heap.length / 2) - 1; i >= 0; i--) {
      heap.#siftDown(i);
    }

    const sorted = new Array(heap.#heap.length);
    for (let i = 0; i < sorted.length; i++) {
      sorted[i] = heap.pop();
    }
    return sorted;
  }

  #siftUp(index) {
    let current = index;
    while (current > 0) {
      const parent = Math.floor((current - 1) / 2);
      if (this.#compare(this.#heap[current], this.#heap[parent]) < 0) {
        [this.#heap[current], this.#heap[parent]] = [this.#heap[parent], this.#heap[current]];
        current = parent;
      } else {
        break;
      }
    }
  }

  #siftDown(index) {
    let current = index;
    const length = this.#heap.length;

    while (true) {
      let smallest = current;
      const left = 2 * current + 1;
      const right = 2 * current + 2;

      if (left < length && this.#compare(this.#heap[left], this.#heap[smallest]) < 0) {
        smallest = left;
      }
      if (right < length && this.#compare(this.#heap[right], this.#heap[smallest]) < 0) {
        smallest = right;
      }

      if (smallest === current) break;
      [this.#heap[current], this.#heap[smallest]] = [this.#heap[smallest], this.#heap[current]];
      current = smallest;
    }
  }
}
