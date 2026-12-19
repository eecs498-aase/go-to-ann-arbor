"""From repo root: python3 -m pip install playwright
python3 -m playwright install chromium --only-shell
python3 tests/pet_picker.py
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright

PETS = ['dog', 'cat', 'ferret']
BOOT = """
document.querySelector('#loading-overlay').remove();
if (navigator.maxTouchPoints) document.body.classList.add('touch-enabled');
"""
PICKER_BOOT = BOOT + """
import { bindPetPicker } from './pet-picker.js';
import { load, save } from '../lamp-game.js';
bindPetPicker(document.querySelector('#pets-popover'), {load, save});
"""


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def open_game(context):
    page = context.new_page()
    page.goto('/', wait_until='domcontentloaded')
    page.locator('#loading-overlay').wait_for(state='hidden', timeout=180000)
    if page.locator('body.hud-minimized').count():
        page.click('#btn-toggle-hud')
    return page


def indicator(page, pet=None):
    # T15–T24. Check both copies and the visible toolbar's actual layout.
    name = pet.title() if pet else ''
    expect(page.locator('#pet-hud')).to_have_count(0)
    for selector in ['#btn-pets', '#cb-pets']:
        button = page.locator(selector)
        label = f'Pets, {name} equipped' if name else 'Pets'
        expect(button).to_have_attribute('aria-label', label)
        species = button.locator('[data-equipped-pet]')
        expect(species).to_have_text(name)
        if button.is_visible():
            expect(button).to_have_accessible_name(label)
            expect(button.locator('svg use[href="#i-paw"]')).to_be_visible()
            expect(button).to_be_in_viewport(ratio=1)
            assert species.is_visible() == bool(name)
            assert species.evaluate('s => s.scrollWidth <= s.clientWidth')


def check(page, pet=None, error=False):
    indicator(page, pet)
    menu = page.locator('#pets-popover')
    expect(menu).to_be_visible()
    status = 'Choose a pet' if pet else 'No pet equipped'
    expect(menu.get_by_role('status')).to_have_text(
        'Could not save your pet choice' if error else status)
    expect(menu.locator('[data-pet]')).to_have_count(5)
    for name in ['rabbit', 'parrot']:
        button = menu.locator(f'[data-pet="{name}"]')
        expect(button).to_be_disabled()
        expect(button.locator('.pet-availability')).to_have_text('Coming soon')
        expect(button.locator('.pet-availability')).to_be_in_viewport()
    for name in PETS:
        button = menu.get_by_role('button', name=name.title(), exact=True)
        expect(button).to_be_in_viewport()
        selected = name == pet
        expect(button).to_have_attribute('aria-pressed', str(selected).lower())
        assert button.evaluate("b => b.classList.contains('active')") == selected
        assert button.get_by_text('Equipped', exact=True).is_visible() == selected
    expect(menu.get_by_role('button', name='Unequip')).to_be_in_viewport()


def choose(page, pet=None, touch=False):
    button = page.locator(f'[data-pet="{pet}"]' if pet else '[data-unequip-pet]')
    button.tap() if touch else button.click()
    check(page, pet)


def regression(context):
    # T01–T08. Start with empty storage and check each selection immediately.
    # Repeated Cat and Unequip clicks should leave the same state in place.
    page = open_game(context)
    indicator(page)
    page.click('#btn-pets')
    check(page)
    for pet in ['dog', 'cat', 'cat', None, None, *PETS, 'dog']:
        choose(page, pet)

    # T09. Toggle the menu with the mouse and verify Dog stays selected.
    page.click('#btn-pets')
    expect(page.locator('#pets-popover')).to_be_hidden()
    indicator(page, 'dog')
    page.click('#btn-pets')
    check(page, 'dog')

    # T10. Dispatch all clicks in one browser task so Playwright cannot
    # add delays between selections. Only the last choice should remain.
    page.evaluate("""() => {
        for (const name of ['cat','ferret','dog'])
            document.querySelector('[data-pet=' + name + ']').click()
    }""")
    check(page, 'dog')
    print('T01–T10 passed')

    # T11–T13. Reload after equipping and unequipping. For Cat, replace
    # the tab while retaining the browser context and its local storage.
    choose(page, 'ferret')
    page.reload(wait_until='domcontentloaded')
    indicator(page, 'ferret')
    page.click('#btn-pets')
    check(page, 'ferret')
    choose(page, 'cat')
    page.close()
    page = open_game(context)
    page.click('#btn-pets')
    check(page, 'cat')
    choose(page)
    page.reload(wait_until='domcontentloaded')
    indicator(page, None)
    page.click('#btn-pets')
    check(page)
    page.evaluate("localStorage.setItem('lamp.save.equippedPet', JSON.stringify('rabbit'))")
    page.reload()
    indicator(page)
    print('T11–T13 passed')


def failed_save(context):
    # T14. Save Dog before blocking writes to the pet key alone.
    # Reload to confirm the error left both the UI and saved choice intact.
    page = open_game(context)
    page.click('#btn-pets')
    choose(page, 'dog')
    page.evaluate("""() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
            if (key === 'lamp.save.equippedPet') throw new DOMException('Quota', 'QuotaExceededError');
            return write.call(this, key, value);
        };
    }""")
    page.click('[data-pet=cat]')
    check(page, 'dog', error=True)
    page.click('[data-unequip-pet]')
    check(page, 'dog', error=True)
    page.reload(wait_until='domcontentloaded')
    page.click('#btn-pets')
    check(page, 'dog')
    print('T14 passed')


def touch(context):
    # Use touch events on the compact toolbar and check the same selection
    # indicators as the desktop workflow after each tap.
    page = open_game(context)
    page.tap('#cb-pets')
    for pet in [*PETS, None]:
        choose(page, pet, touch=True)


def models(context):
    # T25–T26
    page = context.new_page()
    page.goto('/pet-preview.html')
    page.wait_for_function('!!window.preview', timeout=10000)
    assert page.evaluate("""() => {
        const {models, updatePetPose} = preview;
        const shapes = new Set();
        for (const {pet, pose} of models) {
            const snapshot = time => {
                updatePetPose(pet, pose, time);
                pet.root.updateMatrixWorld();
                const values = [];
                pet.root.traverse(node => {
                    if (node.isMesh && !node.geometry.attributes.position.count) throw Error('empty mesh');
                    values.push(...node.matrixWorld.elements);
                });
                if (!values.every(Number.isFinite)) throw Error('bad transform');
                return JSON.stringify(values);
            };
            if (!pet.body.children.some(c => c.isMesh)) return false;
            if (snapshot(0) === snapshot(.1)) return false;
            if ((pet.body.position.y < pet.height) !== (pose === 'seated')) return false;
            if ((pet.legs[1].pivot.rotation.x !== 0) !== (pose === 'trotting')) return false;
            if (pose === 'idle') shapes.add(snapshot(0));
        }
        return models.length === 9 && shapes.size === 3;
    }""")


def companion(context):
    page = open_game(context)
    page.evaluate("""async () => {
        const [{ Scene, Vector3, Raycaster }, { ThirdPersonControllerManager }, { CameraSystem },
            { PetCompanion }, { bindPetPicker }, { load, save }] = await Promise.all([
            import('three/webgpu'), import('/js/controllers.js'), import('/js/cameras.js'),
            import('/js/pet-companion.js'), import('/js/pet-picker.js'), import('/lamp-game.js')
        ]);
        const check = (ok, message) => { if (!ok) throw Error(message); };
        const scene = new Scene();
        scene.matrixWorldAutoUpdate = false;
        const cm = new ThirdPersonControllerManager(scene);
        const pet = new PetCompanion(cm);
        const camera = new CameraSystem(document.createElement('canvas'), cm);
        const status = () => document.querySelector('[data-pet-status]').textContent;
        const select = species => document.querySelector(species ? '[data-pet=' + species + ']'
            : '[data-unequip-pet]').click();
        const countPets = () => {
            let count = 0;
            scene.traverse(node => { if (node.name === 'PlayerPet') count++; });
            return count;
        };
        let seconds = 0;
        const menu = document.querySelector('#pets-popover');
        let listeners = new AbortController();
        let failSave = false;
        const bind = () => bindPetPicker(menu, {
            load, save: (key, value) => !failSave && save(key, value),
            onEquip(species) { pet.equip(species); return pet.update(0, seconds); },
            signal: listeners.signal
        });
        let report = bind();
        const tick = (frames = 1) => {
            for (let i = 0; i < frames; i++) report(pet.update(1/60, seconds += 1/60));
        };

        for (const [kind, species] of [['sedan', 'dog'], ['suv', 'dog'], ['suv', 'cat'], ['sports', 'ferret']]) {
            cm.restyleCar({kind, hex: 0x778899});
            camera.setCameraPreset('chase');
            select(species);
            const name = species[0].toUpperCase() + species.slice(1);
            check(status() === name + ' is in the passenger seat', 'passenger status');
            check(camera.activePresetId === 'chase' && countPets() === 1, 'equip preserves camera and singleton');
            camera.setCameraPreset('pov');
            camera.orbitYawOffset = -1.55;
            camera.orbitPitchOffset = 0.5;
            camera.update(1/60, seconds);
            scene.updateMatrixWorld(true);
            camera.camera.updateMatrixWorld(true);
            const eye = camera.camera.position;
            const head = pet.pet.head.getWorldPosition(new Vector3());
            const screen = head.clone().project(camera.camera);
            check(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1 && Math.abs(screen.z) < 1, kind + ' cockpit framing');
            const visible = pet.pet.head.children.some(mesh => {
                const target = mesh.getWorldPosition(new Vector3());
                const ray = new Raycaster(eye, target.sub(eye).normalize(), camera.camera.near);
                const [hit] = ray.intersectObject(cm.entities.car.chassisPivot);
                return pet.pet.head.children.includes(hit?.object);
            });
            check(visible, kind + ' cabin occludes pet');
        }
        const ferret = pet.pet.root;
        cm.restyleCar({kind: 'suv', hex: 0x778899});
        tick();
        check(ferret.parent === cm.entities.car.chassisPivot && countPets() === 1, 'reattach after chassis change');
        failSave = true;
        select('dog');
        tick(2);
        check(pet.pet.root === ferret && status() === 'Could not save your pet choice', 'failed switch');
        select(null);
        check(pet.pet.root === ferret, 'failed unequip');
        failSave = false;
        listeners.abort();
        pet.equip(null);
        listeners = new AbortController();
        report = bind();
        check(pet.pet.species === 'ferret' && countPets() === 1, 'restore saved species');

        cm.setMode('person');
        tick();
        check(pet.pet.root.parent === scene && countPets() === 1 &&
            status() === 'Ferret is following you', 'exit onto dry ground');
        const hasWorldPosition = root =>
            new Vector3().setFromMatrixPosition(root.matrixWorld).distanceTo(root.position) < 0.001;
        check(hasWorldPosition(pet.pet.root), 'update the walking pet world transform with scene updates disabled');
        select('dog');
        camera.setCameraPreset('chase', true);
        camera.orbitYawOffset = 0;
        camera.orbitPitchOffset = 0.12;
        camera.zoomMultiplier = 0.72;
        camera.update(1/60, seconds);
        camera.camera.updateMatrixWorld(true);
        const paw = pet.pet.legs[0].pivot.children[1].getWorldPosition(new Vector3()).project(camera.camera);
        check(Math.abs(paw.x) < 1 && Math.abs(paw.y) < 1,
            'keep dog in the walking chase frame when zoomed in: ' + paw.toArray());
        select('ferret');
        const player = cm.entities.person;
        cm.teleportActiveTo(845, 242, 0);
        tick();
        check(pet.pet.root.position.distanceTo(player.position) < 1, 'ferret catches up close beside the player');
        for (const speed of [2, 8]) {
            player.speed = speed;
            for (let i = 0; i < 60; i++) {
                player.position.z += speed / 60;
                tick();
            }
            check(pet.pet.root.position.distanceTo(player.position) < 2.5, 'follow at speed ' + speed);
            check(hasWorldPosition(pet.pet.root), 'update the world transform while following');
        }
        player.speed = 0;
        tick(120);
        const settled = pet.pet.root.position.clone();
        tick(10);
        check(pet.pet.root.position.equals(settled) && pet.pet.legs[0].pivot.rotation.x === 0, 'settled pet');

        const wall = side => {
            const x = player.position.x + side * 0.9;
            return { minX: x - 0.2, maxX: x + 0.2, minZ: player.position.z - 2, maxZ: player.position.z + 0.4, maxY: 3 };
        };
        const side = pet.side;
        cm.colliders.push(wall(side));
        cm._colliderCells = null;
        player.teleports++;
        tick();
        check(pet.side === -side && pet.pet.root.parent === scene, 'try the clear side');
        player.speed = 2;
        for (let i = 0; i < 60; i++) {
            player.position.z += player.speed / 60;
            tick();
            check(cm.clearSpot(pet.pet.root.position.x, pet.pet.root.position.z, 0.38, pet.pet.root.position.y),
                'avoid a wall while following');
        }
        player.position.z -= 2;
        player.speed = 0;
        cm.colliders.push(wall(-side));
        cm._colliderCells = null;
        player.teleports++;
        tick();
        check(countPets() === 0 && status() === 'Ferret is waiting for a clear spot nearby',
            'wait while both arrival spots are blocked');
        cm.colliders.length = 0;
        cm._colliderCells = null;
        tick();
        check(countPets() === 1, 'rejoin when a clear spot opens');

        const waiting = () => {
            tick();
            check(countPets() === 0 && status().includes('will rejoin you'), 'pet waits offscreen');
        };
        player.swimming = true;
        waiting();
        player.swimming = false;
        tick();
        check(countPets() === 1, 'rejoin after swimming');
        for (const mode of ['cyclist', 'helicopter', 'kayak']) {
            cm.setMode(mode);
            waiting();
        }
        cm.restyleCar({kind: 'sportbike', hex: 0x778899});
        cm.setMode('car');
        waiting();
        cm.restyleCar({kind: 'suv', hex: 0x778899});
        tick();
        check(countPets() === 1 && status() === 'Ferret is in the passenger seat', 'rejoin after unsupported transport');
        select(null);
        check(countPets() === 0 && status() === 'No pet equipped', 'unequip companion');
    }""")


def sounds(context):
    page = open_game(context)
    page.evaluate("""async () => {
        const [{ Scene }, { ThirdPersonControllerManager }, { PetCompanion },
            { createEventResources, playEvent }] = await Promise.all([
            import('three/webgpu'), import('/js/controllers.js'),
            import('/js/pet-companion.js'), import('/js/audio-events.js')
        ]);
        const check = (ok, message) => { if (!ok) throw Error(message); };
        const cm = new ThirdPersonControllerManager(new Scene());
        cm.restyleCar({kind: 'suv', hex: 0x778899});
        cm.setMode('car');
        const calls = [];
        const companion = new PetCompanion(cm, (kind, locate) => calls.push({kind, locate}));
        const advance = seconds => {
            for (let frame = 0; frame < seconds * 20; frame++) companion.update(0.05, frame * 0.05);
        };
        const audio = new OfflineAudioContext(1, 4 * 24000, 24000);
        const resources = createEventResources(audio);
        for (const [index, [species, kind]] of [['dog', 'bark'], ['cat', 'meow'], ['ferret', 'dook']].entries()) {
            companion.equip(species);
            advance(11);
            check(calls.length === 0, 'call too soon after equip');
            advance(18);
            check(calls.length === 1 && calls[0].kind === kind, 'missing species call');
            const call = calls.shift();
            const at = call.locate().clone();
            const chassis = cm.entities.car.chassisPivot;
            chassis.position.x += 10;
            check(call.locate().distanceTo(at) > 9, 'call position should follow the car');
            advance(16);
            check(calls.length === 0, 'calls too close together');
            advance(60);
            check(calls.length >= 1, 'recurring call missing');
            calls.length = 0;
            cm.setMode('cyclist');
            advance(80);
            check(call.locate() === null && calls.length === 0, 'offscreen pet should be quiet');
            cm.setMode('car');
            const voice = playEvent(audio, resources, kind, audio.destination, { when: index, seed: 10 });
            check(voice.endTime > index && voice.endTime < index + 1, 'invalid call duration');
        }
        companion.equip(null);
        advance(80);
        check(calls.length === 0, 'unequipped pet should be quiet');
        const samples = (await audio.startRendering()).getChannelData(0);
        for (let index = 0; index < 3; index++) {
            const call = samples.subarray(index * 24000, (index + 1) * 24000);
            check(call.every(Number.isFinite) && call.some(sample => Math.abs(sample) > 0.02),
                'call should render audible samples');
        }
    }""")


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory='Web')) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch()
    failures = []
    for test in [regression, failed_save, touch, models, companion, sounds]:
        options = dict(has_touch=True, viewport=dict(width=390, height=844)) if test == touch else {}
        context = browser.new_context(base_url=f'http://127.0.0.1:{server.server_port}', **options)
        boot = BOOT if test in [companion, sounds] else PICKER_BOOT
        context.route('**/js/main.js?*', lambda route: route.fulfill(content_type='text/javascript', body=boot))
        context.on('weberror', lambda event: failures.append(str(event.error)))
        context.on('console', lambda msg: failures.append(msg.text) if msg.type == 'error' and
                   not msg.location['url'].endswith('/lamp-build.js') else None)
        try:
            test(context)
            print(test.__name__, 'passed')
        except Exception as exc:
            failures.append(f'{test.__name__}: {exc}')
        finally:
            context.close()
    browser.close()
    server.shutdown()
    if failures:
        sys.exit('\n'.join(failures))
