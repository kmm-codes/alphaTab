/**
 * The browser keeps one engraving in the canvas, also when it renders before its delayed start (initialRender runs
 * with the next frame), PlayMorePiano #1273.
 *
 * @target web
 */
import { Environment } from '@coderline/alphatab/Environment';
import { BrowserUiFacade } from '@coderline/alphatab/platform/javascript/BrowserUiFacade';
import { WebPlatform } from '@coderline/alphatab/platform/javascript/WebPlatform';
import { RenderFinishedEventArgs } from '@coderline/alphatab/rendering/RenderFinishedEventArgs';
import { Settings } from '@coderline/alphatab/Settings';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('BrowserUiFacade', () => {
    /** As much of an element as the facade needs to place results. */
    class FakeElement {
        public children: FakeElement[] = [];
        public style: Record<string, string> = {};
        public classList = { add: () => {} };
        public textContent = '';
        public childNodes = { item: (i: number) => this.children[i] };
        public get childElementCount(): number {
            return this.children.length;
        }
        public get lastElementChild(): FakeElement {
            return this.children[this.children.length - 1];
        }
        public appendChild(child: FakeElement): void {
            this.children.push(child);
        }
        public removeChild(child: FakeElement): void {
            this.children.splice(this.children.indexOf(child), 1);
        }
    }

    const platform = Environment.webPlatform;
    const usePlatform = (value: WebPlatform) => Object.defineProperty(Environment, 'webPlatform', { value });

    beforeEach(() => {
        usePlatform(WebPlatform.Browser);
        vi.stubGlobal('window', {});
        vi.stubGlobal('document', { createElement: () => new FakeElement() });
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                public observe(): void {}
                public unobserve(): void {}
            }
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        usePlatform(platform);
    });

    it('replaces the results of a render that came before initialRender', () => {
        const canvas = new FakeElement();
        const facade = new BrowserUiFacade(new FakeElement() as unknown as HTMLElement);
        const settings = new Settings();
        settings.core.enableLazyLoading = false;
        Reflect.set(facade, '_api', { canvasElement: { element: canvas }, settings });
        const render = (results: number) => {
            for (let i = 0; i < results; i++) {
                facade.beginAppendRenderResults(new RenderFinishedEventArgs());
            }
            facade.beginAppendRenderResults(null);
        };

        render(3);
        expect(canvas.childElementCount).toBe(3);
        render(3);
        expect(canvas.childElementCount).toBe(3);
        render(2);
        expect(canvas.childElementCount).toBe(2);
    });
});
