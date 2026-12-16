const DESTINATION = { x: 808, z: 222.6, name: 'School of Kinesiology · Main Entrance' };
// City footprint bounds, with room for the paths outside each face.
const KINESIOLOGY = { minX: 740.5, maxX: 817, minZ: 140.5, maxZ: 221.5, radius: 9 };
// The Diag-side walk along Mason Hall, including the spur to its entrance.
const MASON_APPROACH = { minX: 769, maxX: 776, minZ: 264, maxZ: 362, radius: 12 };
const QUEST_ID = 'diag-to-kinesiology';
const REWARD = 100;
const ARB_PICKUP_RADIUS = 9;
const ARB_RIDE_DISTANCE = 6;
const BOOKS = {
  id: 'books-for-class', name: 'Books for Class', reward: 125,
  pickup: { x: 646.8, z: -143.9, name: 'North Quad · Course books' },
  delivery: { x: 770, z: 330.8, name: 'Mason Hall · Room 1437' }
};
const ARB = {
  // Keep the existing ID so a first-clear claim from the walking version still counts.
  id: 'walk-into-the-arb', name: 'Bike to the Arb', reward: 175,
  approaches: [
    {
      id: 'geddes',
      pin: { x: 1948.2, z: 428.5, name: 'Arb · Geddes Avenue bike approach', radius: 35 },
      photo: { x: 1952.6, z: 372.5, name: 'Arb photo · Geddes trail junction' }
    },
    {
      id: 'washington-heights',
      pin: { x: 1775.9, z: -104.5, name: 'Arb · Washington Heights bike approach', radius: 35 },
      photo: { x: 1806.8, z: -120, name: 'Arb photo · Washington Heights path' }
    }
  ]
};
export const SHIPPED_QUEST_REWARDS = [REWARD, BOOKS.reward, ARB.reward];

function within({ x, z }, point, radius) {
  return Boolean(point) && Math.hypot(x - point.x, z - point.z) <= radius;
}

function inBuildingApproach({ x, z }, { minX, maxX, minZ, maxZ, radius }) {
  const dx = Math.max(minX - x, 0, x - maxX);
  const dz = Math.max(minZ - z, 0, z - maxZ);
  return Math.hypot(dx, dz) <= radius;
}

export class QuestPlay {
  constructor({ controller, start, marker, markerHeight, activityActive, onChange, notice, claimReward, progress, claimedQuestIds = [], saveProgress = () => true }) {
    this.controller = controller;
    this.startPin = { x: start.x, z: start.z, name: 'The Diag · Block M' };
    this.marker = marker;
    this.markerHeight = markerHeight;
    this.activityActive = activityActive;
    this.onChange = onChange;
    this.notice = notice;
    this.claimReward = claimReward;
    this.saveProgress = saveProgress;
    this.trackedId = [BOOKS.id, ARB.id].includes(progress?.trackedId) ? progress.trackedId : QUEST_ID;
    this.booksStage = ['pickup', 'delivery', 'complete'].includes(progress?.booksStage) ? progress.booksStage : 'available';
    this.arbStage = ['photo', 'complete'].includes(progress?.arbStage) ? progress.arbStage
      : this.trackedId === ARB.id || ['gate', 'trail', 'ride'].includes(progress?.arbStage) ? 'ride' : 'available';
    this.arbApproach = ARB.approaches.find((area) => area.id === progress?.arbApproach)
      ?? (this.arbStage === 'photo' ? ARB.approaches[0] : null);
    this.arbRide = null;
    this.approach = null;
    this.status = ['active', 'complete'].includes(progress?.diagStage) ? progress.diagStage
      : claimedQuestIds.includes(QUEST_ID) ? 'complete' : 'available';
    this.updateDisplay();
  }

  canOpenJournal() {
    const { activeMode, entities: { person: p } } = this.controller;
    return activeMode === 'person'
      && !this.activityActive() && !p.sitting && !p.swing && !p.fallen && !p.chute
      && !p.onBus && !p.swimming && p.grounded !== false
      && Math.hypot(p.position.x - this.startPin.x, p.position.z - this.startPin.z) <= 10;
  }

  track(id, replay = false) {
    if (![QUEST_ID, BOOKS.id, ARB.id].includes(id)) return false;
    const booksStage = id === BOOKS.id && (this.booksStage === 'available' || replay) ? 'pickup' : this.booksStage;
    const restartArb = id === ARB.id && (this.arbStage === 'available' || replay);
    const arbStage = restartArb ? 'ride' : this.arbStage;
    const arbApproach = restartArb ? null : this.arbApproach;
    const diagStage = id === QUEST_ID && (this.status === 'available' || replay) ? 'active' : this.status;
    const changesProgress = id !== this.trackedId || booksStage !== this.booksStage || arbStage !== this.arbStage || diagStage !== this.status;
    const progress = { trackedId: id, diagStage, booksStage, arbStage, ...(arbApproach ? { arbApproach: arbApproach.id } : {}) };
    if (changesProgress && !this.saveProgress(progress)) {
      this.notice('Could not save quest selection. Try again.', 3, 'quest');
      return false;
    }
    this.status = diagStage;
    this.trackedId = id;
    this.booksStage = booksStage;
    this.arbStage = arbStage;
    this.arbApproach = arbApproach;
    this.arbRide = null;
    this.approach = null;
    this.updateDisplay();
    return true;
  }

  get booksPin() {
    if (this.booksStage === 'complete') return null;
    return this.booksStage === 'delivery' ? BOOKS.delivery : BOOKS.pickup;
  }

  insideBooksPoint({ x, z }) {
    if (this.booksStage === 'delivery') return inBuildingApproach({ x, z }, MASON_APPROACH);
    return this.booksStage === 'pickup' && within({ x, z }, BOOKS.pickup, 4);
  }

  get arbPin() {
    if (this.arbStage === 'complete') return null;
    return this.arbStage === 'photo' ? this.arbApproach.photo : ARB.approaches[0].pin;
  }

  get progress() {
    const { trackedId, booksStage, arbStage, arbApproach } = this;
    return { trackedId, diagStage: this.status, booksStage, arbStage, ...(arbApproach ? { arbApproach: arbApproach.id } : {}) };
  }

  interactionHint() {
    const p = this.controller.entities.person;
    if (!this.isWalking(p) || !this.atGroundLevel(p)) return '';
    if (this.trackedId === ARB.id && this.arbStage === 'photo' && within(p.position, this.arbPin, ARB_PICKUP_RADIUS)) {
      return 'Pick up photo';
    }
    if (this.trackedId === BOOKS.id && this.approach && this.approach.revision === this.controller.teleportRevision
      && this.insideBooksPoint(p.position)) {
      return this.booksStage === 'pickup' ? 'Pick up books' : 'Hand in books';
    }
    return '';
  }

  interact() {
    if (!this.interactionHint()) return false;
    if (this.trackedId === ARB.id) this.collectArbPhoto();
    else this.advanceBooks();
    return true;
  }

  advanceBooks() {
    const pickup = this.booksStage === 'pickup';
    const booksStage = pickup ? 'delivery' : 'complete';
    const progress = { ...this.progress, booksStage };
    const earned = pickup ? 0 : this.claimReward(BOOKS.id, BOOKS.reward, progress);
    if ((pickup && !this.saveProgress(progress)) || earned === null) {
      this.notice('Could not save the books quest. Try again.', 3, 'quest');
      return;
    }
    this.booksStage = booksStage;
    this.approach = null;
    this.updateDisplay();
    const reward = earned ? ` · +${earned} coins` : '';
    this.notice(pickup ? 'Books collected' : `Quest Complete · Books for Class${reward}`, 3, 'quest');
  }

  isWalking(p) {
    return this.controller.activeMode === 'person' && p.grounded && !p.riding
      && !p.sitting && !p.swing && !p.fallen && !p.chute && !p.onBus && !p.swimming
      && !this.activityActive();
  }

  get bike() {
    const { activeMode, entities, carLook } = this.controller;
    if (activeMode === 'cyclist') return entities.cyclist;
    return activeMode === 'car' && ['bicycle', 'ebike'].includes(carLook?.kind) ? entities.car : null;
  }

  arbAreaAt(position) {
    return ARB.approaches.find(({ pin }) => within(position, pin, pin.radius));
  }

  // Sampling both sides of movement excludes teleports and vehicle exits that happen before movement.
  beforeMovement(mapOpen) {
    const p = this.controller.entities.person;
    if (this.trackedId === BOOKS.id) {
      if (!this.isWalking(p) || !this.insideBooksPoint(p.position)) this.approach = null;
      return !mapOpen && this.booksPin && this.isWalking(p) && !this.insideBooksPoint(p.position);
    }
    if (this.trackedId === ARB.id) {
      const bike = this.arbStage === 'ride' && !mapOpen ? this.bike : null;
      if (!bike || bike.airborne || bike.tumble) {
        this.arbRide = null;
        return false;
      }
      return { bike, x: bike.position.x, z: bike.position.z, revision: this.controller.teleportRevision };
    }
    return this.status === 'active' && !mapOpen && this.isWalking(p) && !inBuildingApproach(p.position, KINESIOLOGY);
  }

  afterMovement(wasOutside) {
    if (this.trackedId === BOOKS.id) {
      const p = this.controller.entities.person;
      if (wasOutside && this.isWalking(p) && p.speed && this.insideBooksPoint(p.position) && this.atGroundLevel(p)) {
        this.approach = { revision: this.controller.teleportRevision };
        if (this.booksStage === 'delivery') this.advanceBooks();
      }
      return;
    }
    if (this.trackedId === ARB.id) {
      if (wasOutside && this.arbStage === 'ride') this.checkArbRide(wasOutside);
      return;
    }
    if (!wasOutside || this.status !== 'active') return;
    const p = this.controller.entities.person;
    if (!this.isWalking(p) || !p.speed || !inBuildingApproach(p.position, KINESIOLOGY)) return;
    if (!this.atGroundLevel(p)) return;

    const earned = this.claimReward(QUEST_ID, REWARD, { ...this.progress, diagStage: 'complete' });
    if (earned === null) {
      this.notice('Could not save reward. Step out and walk back in to retry.', 4, 'quest');
      return;
    }
    this.status = 'complete';
    this.updateDisplay();
    const reward = earned ? ` · +${earned} coins` : '';
    this.notice(`Quest Complete · School of Kinesiology${reward}`, 3, 'quest');
  }

  checkArbRide(previous) {
    const bike = this.bike;
    const revision = this.controller.teleportRevision;
    const area = bike === previous.bike && revision === previous.revision && !bike.airborne && !bike.tumble
      ? this.arbAreaAt(bike.position) : null;
    if (!area) {
      this.arbRide = null;
      return;
    }
    const distance = Math.hypot(bike.position.x - previous.x, bike.position.z - previous.z);
    if (!bike.speed || !distance) return;
    const previousArea = this.arbAreaAt(previous);
    if (previousArea === area) {
      const ride = this.arbRide;
      const ridden = ride?.area === area && ride.revision === revision ? ride.distance : 0;
      this.arbRide = { area, revision, distance: ridden + distance };
      if (this.arbRide.distance < ARB_RIDE_DISTANCE) return;
    }
    this.arbRide = null;
    if (!this.saveProgress({ ...this.progress, arbStage: 'photo', arbApproach: area.id })) {
      this.notice('Could not save the Arb quest. Ride a little farther to retry.', 4, 'quest');
      return;
    }
    this.arbStage = 'photo';
    this.arbApproach = area;
    this.updateDisplay();
    this.notice('Arb reached · Dismount and pick up the photo', 4, 'quest');
  }

  collectArbPhoto() {
    const earned = this.claimReward(ARB.id, ARB.reward, { ...this.progress, arbStage: 'complete' });
    if (earned === null) {
      this.notice('Could not save the photo pickup. Try again.', 4, 'quest');
      return;
    }
    this.arbStage = 'complete';
    this.approach = null;
    this.updateDisplay();
    this.notice(`Quest Complete · ${ARB.name}${earned ? ` · +${earned} coins` : ''}`, 3, 'quest');
  }

  atGroundLevel(p) {
    const { x, y, z } = p.position;
    return Math.abs(y - this.controller.getGroundHeight(x, z, 'person')) <= 0.75;
  }

  updateDisplay() {
    const books = this.trackedId === BOOKS.id;
    const arb = this.trackedId === ARB.id;
    const active = arb ? this.arbStage !== 'complete' : books ? this.booksStage !== 'complete' : this.status === 'active';
    const diagPin = this.status === 'complete' ? null : this.status === 'active' ? DESTINATION : this.startPin;
    const pin = arb ? this.arbPin : books ? this.booksPin : diagPin;
    const objectives = {
      [QUEST_ID]: 'Walk to the School of Kinesiology',
      [BOOKS.id]: this.booksStage === 'delivery' ? 'Books collected · Walk to Mason Hall from the Diag' : 'Find the book stand at North Quad',
      [ARB.id]: this.arbStage === 'photo' ? `Dismount · Pick up the photo on the ${this.arbApproach.id === 'geddes' ? 'Geddes' : 'Washington Heights'} path`
        : 'Bike into or through either Arb circle · Geddes Ave or Washington Heights'
    };
    this.marker.visible = Boolean(pin);
    if (pin) this.marker.position.set(pin.x, this.markerHeight(pin.x, pin.z), pin.z);
    this.onChange(pin, active, {
      trackedId: this.trackedId, objective: objectives[this.trackedId],
      hub: this.startPin,
      booksPickup: books && this.booksStage === 'pickup' ? BOOKS.pickup : null,
      arbPhoto: arb && this.arbStage === 'photo' ? this.arbPin : null,
      areas: arb && this.arbStage === 'ride' ? ARB.approaches.map(({ pin }) => pin) : [],
      starts: [
        ...(pin !== this.startPin ? [this.startPin] : []),
        ...(!books && this.booksStage === 'available' ? [BOOKS.pickup] : []),
        ...(arb && this.arbStage === 'ride' ? ARB.approaches.slice(1).map(({ pin }) => pin) : []),
        ...(!arb && this.arbStage === 'available' ? [ARB.approaches[0].pin] : [])
      ],
      entries: [
        { id: QUEST_ID, name: 'Diag to Kinesiology', reward: REWARD, status: this.status },
        { id: BOOKS.id, name: BOOKS.name, reward: BOOKS.reward, status: this.booksStage },
        { id: ARB.id, name: ARB.name, reward: ARB.reward, status: this.arbStage }
      ]
    });
  }

  dispose() {
    this.marker.removeFromParent();
    this.marker.geometry.dispose();
    this.marker.material.dispose();
  }
}
