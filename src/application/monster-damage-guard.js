/** Guard native damage selectors and the callbacks they return. Checking only at damage ingress
 * is insufficient: audio, text, status, loot and subclass callbacks can replace the active world.
 * No proxy is applied to a shared monster, actor, grid or constructor stored by the runtime.
 */
export function guardMonsterDamagePorts(ports, check) {
  if (!check) return ports;
  check();
  const callbacks = new WeakMap();
  const wrap = (method) => {
    if (typeof method !== 'function') return method;
    if (!callbacks.has(method))
      callbacks.set(
        method,
        new Proxy(method, {
          apply(target, receiver, args) {
            check();
            const result = Reflect.apply(target, receiver, args);
            check();
            return wrap(result);
          },
          construct(target, args, newTarget) {
            check();
            const result = Reflect.construct(target, args, newTarget);
            check();
            return result;
          },
        }),
      );
    return callbacks.get(method);
  };
  const guard = (group) =>
    Object.defineProperties(
      {},
      Object.fromEntries(
        Reflect.ownKeys(group).map((key) => [
          key,
          {
            enumerable: true,
            get() {
              check();
              const value = Reflect.get(group, key, group);
              check();
              return wrap(value);
            },
            set(value) {
              check();
              Reflect.set(group, key, value, group);
              check();
            },
          },
        ]),
      ),
    );
  return Object.fromEntries(
    Object.entries(ports).map(([key, group]) => [
      key,
      key === 'actor'
        ? group
        : typeof group === 'function'
          ? wrap(group)
          : group && typeof group === 'object'
            ? guard(group)
            : group,
    ]),
  );
}
