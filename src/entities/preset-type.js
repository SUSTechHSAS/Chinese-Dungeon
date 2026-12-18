/** Configuration-only variants: retain a named, direct subtype without shared instance state. */
export function createPresetType(Base, name, defaults) {
  return {
    [name]: class extends Base {
      constructor(configuration = {}) {
        super({ ...defaults(), ...configuration });
      }
    },
  }[name];
}
