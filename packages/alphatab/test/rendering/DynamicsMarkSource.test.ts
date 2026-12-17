/**
 * Dynamics marks where the source names them, PlayMorePiano #1136. Web-only: the C# side is
 * exercised by the PlayMorePiano adapter against the generated API.
 *
 * @target web
 */
import { ScoreLoader } from '@coderline/alphatab/importer/ScoreLoader';
import { LayoutMode } from '@coderline/alphatab/LayoutMode';
import { Logger } from '@coderline/alphatab/Logger';
import { CrescendoType } from '@coderline/alphatab/model/CrescendoType';
import { DynamicValue } from '@coderline/alphatab/model/DynamicValue';
import { MusicFontSymbol } from '@coderline/alphatab/model/MusicFontSymbol';
import type { Score } from '@coderline/alphatab/model/Score';
import { ScoreRenderer } from '@coderline/alphatab/rendering/ScoreRenderer';
import { Settings } from '@coderline/alphatab/Settings';
import { VisualTestHelper } from 'test/visualTests/VisualTestHelper';
import { describe, expect, it } from 'vitest';

describe('DynamicsMarkSource', () => {
    const attributes =
        '<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>' +
        '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>';

    function note(step: string, octave: number, duration: number, type: string, staff: number): string {
        const voice = staff === 1 ? 1 : 5;
        return `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration><voice>${voice}</voice><type>${type}</type><staff>${staff}</staff></note>`;
    }

    function rest(duration: number, type: string, staff: number): string {
        const voice = staff === 1 ? 1 : 5;
        return `<note><rest/><duration>${duration}</duration><voice>${voice}</voice><type>${type}</type><staff>${staff}</staff></note>`;
    }

    function dynamics(value: string, staff: number): string {
        return `<direction placement="below"><direction-type><dynamics><${value}/></dynamics></direction-type><staff>${staff}</staff></direction>`;
    }

    function wedge(type: string, staff: number): string {
        return `<direction placement="below"><direction-type><wedge type="${type}" number="1"/></direction-type><staff>${staff}</staff></direction>`;
    }

    const backup = '<backup><duration>4</duration></backup>';

    function piece(measures: string[]): string {
        return `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">
${measures.map((m, i) => `    <measure number="${i + 1}">${i === 0 ? attributes : ''}${m}</measure>`).join('\n')}
  </part>
</score-partwise>`;
    }

    /**
     * Shaped like "Last Ferry" (PlayMorePiano, 17.12.2026): no mark in bar 1, which opens with a
     * rest; a crescendo, then mf on beat 3, mp, p - all for the upper staff only.
     */
    const firstMarkLater = piece([
        rest(1, 'quarter', 1) + note('A', 4, 1, 'quarter', 1) + note('F', 4, 1, 'quarter', 1) + note('D', 4, 1, 'quarter', 1) +
            backup +
            note('D', 3, 4, 'whole', 2),
        wedge('crescendo', 1) + note('C', 4, 2, 'half', 1) + note('E', 4, 2, 'half', 1) +
            backup +
            note('G', 2, 2, 'half', 2) + note('G', 2, 2, 'half', 2),
        wedge('stop', 1) + note('B', 4, 2, 'half', 1) + dynamics('mf', 1) + note('G', 4, 2, 'half', 1) +
            backup +
            note('G', 3, 2, 'half', 2) + note('G', 3, 2, 'half', 2),
        dynamics('mp', 1) + note('D', 5, 4, 'whole', 1) + backup + note('G', 2, 4, 'whole', 2),
        dynamics('p', 1) + note('C', 4, 4, 'whole', 1) + backup + note('C', 3, 4, 'whole', 2)
    ]);

    /** A mark on beat 1 of bar 1 for the upper staff, then three bars without any. */
    const markOnBeatOne = piece([
        dynamics('p', 1) + note('E', 4, 2, 'half', 1) + note('G', 4, 2, 'half', 1) + backup + note('C', 3, 4, 'whole', 2),
        note('F', 4, 4, 'whole', 1) + backup + note('F', 2, 4, 'whole', 2),
        note('E', 4, 4, 'whole', 1) + backup + note('G', 2, 4, 'whole', 2),
        note('C', 4, 4, 'whole', 1) + backup + note('C', 3, 4, 'whole', 2)
    ]);

    /** Each hand its own marks: f / p in bar 1, mf for the upper staff in bar 2, pp for the lower on beat 3 of bar 3. */
    const marksPerStaff = piece([
        dynamics('f', 1) + note('E', 4, 4, 'whole', 1) + backup + dynamics('p', 2) + note('C', 3, 4, 'whole', 2),
        dynamics('mf', 1) + note('F', 4, 4, 'whole', 1) + backup + note('F', 2, 4, 'whole', 2),
        note('E', 4, 4, 'whole', 1) + backup + note('G', 2, 2, 'half', 2) + dynamics('pp', 2) + note('G', 2, 2, 'half', 2),
        note('C', 4, 4, 'whole', 1) + backup + note('C', 3, 4, 'whole', 2)
    ]);

    /** The same mark twice: the source restates f in bar 3. */
    const restatedMark = piece([
        dynamics('f', 1) + note('E', 4, 4, 'whole', 1) + backup + note('C', 3, 4, 'whole', 2),
        note('F', 4, 4, 'whole', 1) + backup + note('F', 2, 4, 'whole', 2),
        dynamics('f', 1) + note('E', 4, 4, 'whole', 1) + backup + note('G', 2, 4, 'whole', 2),
        note('C', 4, 4, 'whole', 1) + backup + note('C', 3, 4, 'whole', 2)
    ]);

    /** A diminuendo the source gives for the lower staff only, closed in bar 2 after the upper staff's notes. */
    const wedgeForLowerStaff = piece([
        note('E', 4, 4, 'whole', 1) + backup + wedge('diminuendo', 2) + note('C', 3, 2, 'half', 2) + note('E', 3, 2, 'half', 2),
        note('F', 4, 4, 'whole', 1) + backup + wedge('stop', 2) + note('F', 2, 4, 'whole', 2),
        note('E', 4, 4, 'whole', 1) + backup + note('G', 2, 4, 'whole', 2),
        note('C', 4, 4, 'whole', 1) + backup + note('C', 3, 4, 'whole', 2)
    ]);

    function load(xml: string, settings: Settings): Score {
        return ScoreLoader.loadScoreFromBytes(new TextEncoder().encode(xml), settings);
    }

    async function renderSvg(score: Score, settings: Settings): Promise<string[]> {
        const renderer = new ScoreRenderer(settings);
        renderer.width = 1200;
        const svgs: string[] = [];
        let renderError: Error | null = null;
        renderer.error.on(error => {
            renderError = error;
        });
        renderer.partialRenderFinished.on(result => {
            svgs.push(result.renderResult as string);
        });
        renderer.renderScore(score, [0]);
        renderer.destroy();
        renderError = renderError as Error | null;
        if (renderError !== null) {
            throw renderError;
        }
        return svgs;
    }

    async function prepare(layoutMode: LayoutMode, barsPerRow: number): Promise<Settings> {
        await VisualTestHelper.prepareAlphaSkia();
        const settings = new Settings();
        VisualTestHelper.prepareSettingsForTest(settings);
        settings.core.engine = 'svg';
        settings.display.layoutMode = layoutMode;
        settings.display.barsPerRow = barsPerRow;
        return settings;
    }

    /** One drawn element of the SVG. */
    class Drawn {
        public kind: string;
        public text: string;
        public y: number;
        public width: number;
        public height: number;
        public path: string;
        public stroked: boolean;
        public constructor(
            kind: string,
            text: string,
            y: number,
            width: number,
            height: number,
            path: string,
            stroked: boolean
        ) {
            this.kind = kind;
            this.text = text;
            this.y = y;
            this.width = width;
            this.height = height;
            this.path = path;
            this.stroked = stroked;
        }
    }

    function parse(svg: string): Drawn[] {
        const drawn: Drawn[] = [];
        const attribute = (tag: string, name: string): string => {
            const match = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
            return match ? match[1] : '';
        };
        // Music font glyphs come as <g transform="translate(x y)"><text>&#...;</text></g>.
        const symbols = /<g transform="translate\(([-\d.e]+) ([-\d.e]+)\)"[^>]*><text[^>]*>([^<]*)<\/text><\/g>/g;
        let symbol: RegExpExecArray | null = symbols.exec(svg);
        while (symbol !== null) {
            drawn.push(new Drawn('symbol', symbol[3], Number.parseFloat(symbol[2]), Number.NaN, Number.NaN, '', false));
            symbol = symbols.exec(svg);
        }
        const elements = /<(text|rect|path)\b([^>]*?)(\/>|>([^<]*)<\/text>)/g;
        let match: RegExpExecArray | null = elements.exec(svg);
        while (match !== null) {
            const tag = match[2];
            const path = attribute(tag, 'd');
            let y = Number.parseFloat(attribute(tag, 'y') || 'NaN');
            if (match[1] === 'path') {
                // a hairpin starts with its open end or its tip: either lies inside its band
                const first = /M\s*([-\d.e]+)[ ,]([-\d.e]+)/.exec(path);
                y = first ? Number.parseFloat(first[2]) : Number.NaN;
            }
            drawn.push(
                new Drawn(
                    match[1],
                    match[4] ?? '',
                    y,
                    Number.parseFloat(attribute(tag, 'width') || 'NaN'),
                    Number.parseFloat(attribute(tag, 'height') || 'NaN'),
                    path,
                    match[1] === 'path' && attribute(tag, 'stroke') !== ''
                )
            );
            match = elements.exec(svg);
        }
        return drawn;
    }

    const dynamicSymbols = new Map<string, DynamicValue>([
        [`&#${MusicFontSymbol.DynamicPPP};`, DynamicValue.PPP],
        [`&#${MusicFontSymbol.DynamicPP};`, DynamicValue.PP],
        [`&#${MusicFontSymbol.DynamicPiano};`, DynamicValue.P],
        [`&#${MusicFontSymbol.DynamicMP};`, DynamicValue.MP],
        [`&#${MusicFontSymbol.DynamicMF};`, DynamicValue.MF],
        [`&#${MusicFontSymbol.DynamicForte};`, DynamicValue.F],
        [`&#${MusicFontSymbol.DynamicFF};`, DynamicValue.FF],
        [`&#${MusicFontSymbol.DynamicFFF};`, DynamicValue.FFF]
    ]);

    /** Hairpin: one stroked open path of three points (CrescendoGlyph.paintGrouped). */
    const isHairpin = (d: Drawn) => d.stroked && (d.path.match(/M/g) ?? []).length === 1 && (d.path.match(/L/g) ?? []).length === 2;

    /** What one staff (0 = upper, 1 = lower) carries: its dynamics glyphs in order and its hairpins. */
    class StaffMarks {
        public dynamics: DynamicValue[] = [];
        public hairpins: number = 0;
    }

    /**
     * Assigns each dynamics glyph and hairpin of every rendered partial to the staff above it:
     * dynamics and hairpins sit in the band below their staff. Staff lines are the long rects one
     * line thick; five distinct line tops make a staff, and the staves of a system alternate upper,
     * lower.
     */
    function marksPerStaffOf(svgs: string[]): StaffMarks[] {
        const result = [new StaffMarks(), new StaffMarks()];
        for (const svg of svgs) {
            const partial = parse(svg);
            const lineTops = [
                ...new Set(partial.filter(d => d.kind === 'rect' && d.width > 50 && d.height < 2).map(d => d.y))
            ].sort((a, b) => a - b);
            expect(lineTops.length % 10).toBe(0);
            const staffTops: number[] = [];
            for (let i = 0; i < lineTops.length; i += 5) {
                staffTops.push(lineTops[i]);
            }
            const staffOf = (y: number): number => {
                let index = -1;
                for (let i = 0; i < staffTops.length; i++) {
                    if (staffTops[i] <= y) {
                        index = i;
                    }
                }
                expect(index).toBeGreaterThanOrEqual(0);
                return index % 2;
            };
            for (const d of partial) {
                if (d.kind === 'symbol' && dynamicSymbols.has(d.text)) {
                    result[staffOf(d.y)].dynamics.push(dynamicSymbols.get(d.text)!);
                } else if (d.kind === 'path' && isHairpin(d)) {
                    result[staffOf(d.y)].hairpins++;
                }
            }
        }
        return result;
    }

    function describeMarks(marks: StaffMarks[]): string {
        return marks
            .map((m, i) => `staff ${i + 1}: [${m.dynamics.map(d => DynamicValue[d]).join(' ')}] hairpins ${m.hairpins}`)
            .join(', ');
    }

    for (const layout of [
        { name: 'page, two bars per system', mode: LayoutMode.Page, barsPerRow: 2 },
        { name: 'horizontal strip', mode: LayoutMode.Horizontal, barsPerRow: -1 }
    ]) {
        it(`draws no mark the source does not name, and each named mark once (${layout.name})`, async () => {
            const settings = await prepare(layout.mode, layout.barsPerRow);
            const marks = marksPerStaffOf(await renderSvg(load(firstMarkLater, settings), settings));
            Logger.info('#1136', `first mark later, ${layout.name}: ${describeMarks(marks)}`);
            expect(marks[0].dynamics).toEqual([DynamicValue.MF, DynamicValue.MP, DynamicValue.P]);
            expect(marks[0].hairpins).toBe(1);
            expect(marks[1].dynamics).toEqual([]);
            expect(marks[1].hairpins).toBe(0);
        });

        it(`keeps a mark on beat 1, under its staff only, and does not repeat it (${layout.name})`, async () => {
            const settings = await prepare(layout.mode, layout.barsPerRow);
            const marks = marksPerStaffOf(await renderSvg(load(markOnBeatOne, settings), settings));
            Logger.info('#1136', `mark on beat one, ${layout.name}: ${describeMarks(marks)}`);
            expect(marks[0].dynamics).toEqual([DynamicValue.P]);
            expect(marks[1].dynamics).toEqual([]);
        });

        it(`draws the marks the source gives each staff under that staff (${layout.name})`, async () => {
            const settings = await prepare(layout.mode, layout.barsPerRow);
            const marks = marksPerStaffOf(await renderSvg(load(marksPerStaff, settings), settings));
            Logger.info('#1136', `marks per staff, ${layout.name}: ${describeMarks(marks)}`);
            expect(marks[0].dynamics).toEqual([DynamicValue.F, DynamicValue.MF]);
            expect(marks[1].dynamics).toEqual([DynamicValue.P, DynamicValue.PP]);
        });

        it(`draws a mark the source restates (${layout.name})`, async () => {
            const settings = await prepare(layout.mode, layout.barsPerRow);
            const marks = marksPerStaffOf(await renderSvg(load(restatedMark, settings), settings));
            Logger.info('#1136', `restated mark, ${layout.name}: ${describeMarks(marks)}`);
            expect(marks[0].dynamics).toEqual([DynamicValue.F, DynamicValue.F]);
            expect(marks[1].dynamics).toEqual([]);
        });

        it(`draws a wedge under the staff the source gives it (${layout.name})`, async () => {
            const settings = await prepare(layout.mode, layout.barsPerRow);
            const marks = marksPerStaffOf(await renderSvg(load(wedgeForLowerStaff, settings), settings));
            Logger.info('#1136', `wedge for lower staff, ${layout.name}: ${describeMarks(marks)}`);
            expect(marks[0].hairpins).toBe(0);
            expect(marks[1].hairpins).toBe(1);
        });
    }

    /** The beats of a bar's one filled voice (the lower staff's MusicXML voice 5 is voice index 4). */
    function beatsOf(score: Score, staffIndex: number, barIndex: number) {
        const voices = score.tracks[0].staves[staffIndex].bars[barIndex].voices.filter(v => !v.isEmpty);
        expect(voices.length).toBe(1);
        return voices[0].beats;
    }

    it('keeps the sounding dynamics of both hands and marks only the beat the source names', async () => {
        const settings = new Settings();
        const score = load(firstMarkLater, settings);
        // Sound (Beat.dynamics, which the MIDI generator reads) is unchanged: a mark for the
        // upper staff still sets the level of both hands from where it stands in the file.
        expect(beatsOf(score, 0, 2)[1].dynamics).toBe(DynamicValue.MF);
        expect(beatsOf(score, 1, 3)[0].dynamics).toBe(DynamicValue.MP);
        expect(beatsOf(score, 1, 4)[0].dynamics).toBe(DynamicValue.P);
        // The mark: only where the file names it.
        const marked = (staffIndex: number) =>
            score.tracks[0].staves[staffIndex].bars.flatMap(b =>
                b.voices.flatMap(v => v.beats.filter(beat => beat.explicitDynamics).map(beat => `${b.index}:${beat.index}`))
            );
        expect(marked(0)).toEqual(['2:1', '3:0', '4:0']);
        expect(marked(1)).toEqual([]);
        expect(score.stylesheet.hideImplicitDynamics).toBe(true);
        // The wedge belongs to the upper staff.
        expect(beatsOf(score, 0, 1).map(b => b.crescendo)).toEqual([CrescendoType.Crescendo, CrescendoType.Crescendo]);
        expect(beatsOf(score, 1, 1).map(b => b.crescendo)).toEqual([CrescendoType.None, CrescendoType.None]);
    });

    it('marks the second half of the lower staff where its own mark stands', async () => {
        const settings = new Settings();
        const score = load(marksPerStaff, settings);
        const lowerBar3 = beatsOf(score, 1, 2);
        expect(lowerBar3.map(b => b.explicitDynamics)).toEqual([false, true]);
        expect(lowerBar3[1].dynamics).toBe(DynamicValue.PP);
    });

    it('keeps the first-beat mark for a source that stores a dynamic on every beat (alphaTex)', async () => {
        const settings = await prepare(LayoutMode.Horizontal, -1);
        const score = ScoreLoader.loadAlphaTex(
            `
            \\track "Piano"
              \\staff {score}
              C4.4 D4 E4 F4 | G4.4{dy p} A4 B4 C5
              \\staff {score}
              \\clef f4 C3.1 | C3.1
            `,
            settings
        );
        const marks = marksPerStaffOf(await renderSvg(score, settings));
        Logger.info('#1136', `alphaTex: ${describeMarks(marks)}`);
        // Unchanged rule for such sources: the first beat shows the model's value, a change shows the new one.
        expect(marks[0].dynamics).toEqual([DynamicValue.F, DynamicValue.P]);
        expect(marks[1].dynamics).toEqual([DynamicValue.F]);
    });
});
