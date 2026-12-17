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
import { bindPetPicker } from './pet-picker.js?v=20261217-pets';
import { load, save } from '../lamp-game.js';
document.querySelector('#loading-overlay').remove();
if (navigator.maxTouchPoints) document.body.classList.add('touch-enabled');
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


with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory='Web')) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch()
    failures = []
    for test in [regression, failed_save, touch, models]:
        options = dict(has_touch=True, viewport=dict(width=390, height=844)) if test == touch else {}
        context = browser.new_context(base_url=f'http://127.0.0.1:{server.server_port}', **options)
        context.route('**/js/main.js?*', lambda route: route.fulfill(content_type='text/javascript', body=BOOT))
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
