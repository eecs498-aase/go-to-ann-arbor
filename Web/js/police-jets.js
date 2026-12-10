export function createPoliceJets() {
  const slots = [{ id: 0, active: false }, { id: 1, active: false }];

  function reconcile(eligible, stars) {
    for (const slot of slots) {
      const active = eligible && stars >= 4 + slot.id;
      if (slot.active !== active) slot.active = active;
    }
  }

  return { slots, reconcile };
}
