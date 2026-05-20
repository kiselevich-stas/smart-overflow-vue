import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  toValue,
  watch,
  type ComputedRef,
  type MaybeRefOrGetter,
  type ShallowRef,
} from 'vue';
import {
  calculateOverflow,
  type CalculateOverflowInput,
  type SmartOverflowItem,
  type SmartOverflowItemId,
  type SmartOverflowResult,
} from '@smart-overflow/core';

export type SmartOverflowVueItem<TMeta = unknown> = Omit<
  SmartOverflowItem<TMeta>,
  'width'
> & {
  /**
   * Optional manual width. If omitted, the composable measures the DOM element.
   */
  width?: number;
};

export type UseSmartOverflowOptions = Omit<
  CalculateOverflowInput,
  'containerWidth' | 'items'
> & {
  /**
   * Enables ResizeObserver-based recalculation.
   *
   * @default true
   */
  observe?: boolean;
};

export type UseSmartOverflowReturn<TMeta = unknown> = {
  containerRef: ShallowRef<HTMLElement | null>;
  overflowRef: ShallowRef<HTMLElement | null>;
  getItemRef: (id: SmartOverflowItemId) => (element: Element | null) => void;
  result: ShallowRef<SmartOverflowResult<TMeta>>;
  visibleItems: ComputedRef<SmartOverflowResult<TMeta>['visibleItems']>;
  hiddenItems: ComputedRef<SmartOverflowResult<TMeta>['hiddenItems']>;
  visibleIds: ComputedRef<SmartOverflowResult<TMeta>['visibleIds']>;
  hiddenIds: ComputedRef<SmartOverflowResult<TMeta>['hiddenIds']>;
  recalculate: () => void;
};

const isBrowser = (): boolean => typeof window !== 'undefined';

const createEmptyResult = <TMeta>(): SmartOverflowResult<TMeta> =>
  calculateOverflow<TMeta>({
    containerWidth: 0,
    items: [],
  });

const isHTMLElement = (value: unknown): value is HTMLElement =>
  isBrowser() && value instanceof HTMLElement;

export const useSmartOverflow = <TMeta = unknown>(
  items: MaybeRefOrGetter<readonly SmartOverflowVueItem<TMeta>[]>,
  options: MaybeRefOrGetter<UseSmartOverflowOptions> = {},
): UseSmartOverflowReturn<TMeta> => {
  const containerRef = shallowRef<HTMLElement | null>(null);
  const overflowRef = shallowRef<HTMLElement | null>(null);
  const result = shallowRef<SmartOverflowResult<TMeta>>(
    createEmptyResult<TMeta>(),
  );

  const itemElements = new Map<SmartOverflowItemId, HTMLElement>();
  const itemRefCallbacks = new Map<
    SmartOverflowItemId,
    (element: Element | null) => void
  >();
  const observedElements = new Set<HTMLElement>();

  let resizeObserver: ResizeObserver | null = null;
  let animationFrameId: number | null = null;

  const observeElement = (element: HTMLElement): void => {
    if (!resizeObserver || observedElements.has(element)) {
      return;
    }

    resizeObserver.observe(element);
    observedElements.add(element);
  };

  const unobserveElement = (element: HTMLElement): void => {
    if (!resizeObserver || !observedElements.has(element)) {
      return;
    }

    resizeObserver.unobserve(element);
    observedElements.delete(element);
  };

  const recalculate = (): void => {
    const currentItems = toValue(items);
    const currentOptions = toValue(options);

    const containerWidth = containerRef.value?.clientWidth ?? 0;
    const overflowIndicatorWidth =
      currentOptions.overflowIndicatorWidth ??
      overflowRef.value?.getBoundingClientRect().width ??
      0;

    const measuredItems: SmartOverflowItem<TMeta>[] = currentItems.map(
      (item) => ({
        ...item,
        width:
          item.width ??
          itemElements.get(item.id)?.getBoundingClientRect().width ??
          0,
      }),
    );

    result.value = calculateOverflow<TMeta>({
      ...currentOptions,
      containerWidth,
      overflowIndicatorWidth,
      items: measuredItems,
    });
  };

  const scheduleRecalculate = (): void => {
    if (!isBrowser()) {
      recalculate();
      return;
    }

    if (animationFrameId !== null) {
      window.cancelAnimationFrame(animationFrameId);
    }

    animationFrameId = window.requestAnimationFrame(() => {
      animationFrameId = null;
      recalculate();
    });
  };

  const setItemElement = (
    id: SmartOverflowItemId,
    element: Element | null,
  ): void => {
    const previousElement = itemElements.get(id);

    if (previousElement) {
      unobserveElement(previousElement);
      itemElements.delete(id);
    }

    if (isHTMLElement(element)) {
      itemElements.set(id, element);
      observeElement(element);
    }

    scheduleRecalculate();
  };

  const getItemRef = (
    id: SmartOverflowItemId,
  ): ((element: Element | null) => void) => {
    const existingCallback = itemRefCallbacks.get(id);

    if (existingCallback) {
      return existingCallback;
    }

    const callback = (element: Element | null): void => {
      setItemElement(id, element);
    };

    itemRefCallbacks.set(id, callback);

    return callback;
  };

  const setupObserver = (): void => {
    const currentOptions = toValue(options);

    if (
      currentOptions.observe === false ||
      !isBrowser() ||
      !('ResizeObserver' in window)
    ) {
      return;
    }

    resizeObserver = new ResizeObserver(() => {
      scheduleRecalculate();
    });

    if (containerRef.value) {
      observeElement(containerRef.value);
    }

    if (overflowRef.value) {
      observeElement(overflowRef.value);
    }

    for (const element of itemElements.values()) {
      observeElement(element);
    }
  };

  const cleanup = (): void => {
    resizeObserver?.disconnect();
    resizeObserver = null;
    observedElements.clear();
    itemElements.clear();
    itemRefCallbacks.clear();

    if (animationFrameId !== null && isBrowser()) {
      window.cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }
  };

  onMounted(() => {
    setupObserver();

    void nextTick(() => {
      scheduleRecalculate();
    });
  });

  onBeforeUnmount(() => {
    cleanup();
  });

  watch(
    containerRef,
    (newElement, oldElement) => {
      if (oldElement) {
        unobserveElement(oldElement);
      }

      if (newElement) {
        observeElement(newElement);
      }

      scheduleRecalculate();
    },
    { flush: 'post' },
  );

  watch(
    overflowRef,
    (newElement, oldElement) => {
      if (oldElement) {
        unobserveElement(oldElement);
      }

      if (newElement) {
        observeElement(newElement);
      }

      scheduleRecalculate();
    },
    { flush: 'post' },
  );

  watch(
    () => [toValue(items), toValue(options)] as const,
    () => {
      void nextTick(() => {
        scheduleRecalculate();
      });
    },
    { deep: true, flush: 'post' },
  );

  return {
    containerRef,
    overflowRef,
    getItemRef,
    result,
    visibleItems: computed(() => result.value.visibleItems),
    hiddenItems: computed(() => result.value.hiddenItems),
    visibleIds: computed(() => result.value.visibleIds),
    hiddenIds: computed(() => result.value.hiddenIds),
    recalculate,
  };
};
