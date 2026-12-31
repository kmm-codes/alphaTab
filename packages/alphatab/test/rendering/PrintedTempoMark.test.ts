/**
 * A tempo mark is drawn as the MusicXML prints it, once per position, PlayMorePiano #1550. Web-only:
 * the C# side is exercised by the PlayMorePiano adapter against the generated API.
 *
 * @target web
 */
import { ScoreLoader } from '@coderline/alphatab/importer/ScoreLoader';
import { LayoutMode } from '@coderline/alphatab/LayoutMode';
import { JsonConverter } from '@coderline/alphatab/model/JsonConverter';
import { MusicFontSymbol } from '@coderline/alphatab/model/MusicFontSymbol';
import type { Score } from '@coderline/alphatab/model/Score';
import { NotationElement } from '@coderline/alphatab/NotationSettings';
import { FontSizes } from '@coderline/alphatab/platform/svg/FontSizes';
import { ScoreRenderer } from '@coderline/alphatab/rendering/ScoreRenderer';
import { Settings } from '@coderline/alphatab/Settings';
import { VisualTestHelper } from 'test/visualTests/VisualTestHelper';
import { describe, expect, it } from 'vitest';

describe('PrintedTempoMark', () => {
    const quarter =
        '<note><pitch><step>B</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type></note>';
    const fourQuarters = quarter + quarter + quarter + quarter;

    function metronome(unit: string, dots: number, perMinute: string): string {
        return `<metronome><beat-unit>${unit}</beat-unit>${'<beat-unit-dot/>'.repeat(dots)}<per-minute>${perMinute}</per-minute></metronome>`;
    }

    function direction(printed: string, sound: string = ''): string {
        const type = printed || '<words>Andante</words>';
        return `<direction><direction-type>${type}</direction-type>${sound ? `<sound tempo="${sound}"/>` : ''}</direction>`;
    }

    /** One entry per part, each a list of bars. */
    function piece(...parts: string[][]): string {
        const attributes =
            '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>';
        const list = parts.map((_, i) => `<score-part id="P${i}"><part-name>Piano</part-name></score-part>`).join('');
        const bars = (part: string[]) =>
            part.map((bar, i) => `<measure number="${i + 1}">${i === 0 ? attributes : ''}${bar}</measure>`).join('');
        return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list>${list}</part-list>${parts
            .map((part, i) => `<part id="P${i}">${bars(part)}</part>`)
            .join('')}</score-partwise>`;
    }

    /** Through JSON, the way the score reaches a render worker. */
    function load(xml: string, settings: Settings): Score {
        const score = ScoreLoader.loadScoreFromBytes(new TextEncoder().encode(xml), settings);
        return JsonConverter.jsObjectToScore(JsonConverter.scoreToJsObject(score), settings);
    }

    /** The tempos of the score: bar, position in the bar and quarter notes per minute. */
    function temposOf(xml: string): string[] {
        return load(xml, new Settings()).masterBars.flatMap(bar =>
            bar.tempoAutomations.filter(a => a.isVisible).map(a => `${bar.index}:${a.ratioPosition} ${a.value}`)
        );
    }

    const noteNames = new Map<MusicFontSymbol, string>([
        [MusicFontSymbol.MetNoteWhole, 'whole'],
        [MusicFontSymbol.MetNoteHalfUp, 'half'],
        [MusicFontSymbol.MetNoteQuarterUp, 'quarter'],
        [MusicFontSymbol.MetNote8thUp, 'eighth'],
        [MusicFontSymbol.MetNote16thUp, '16th'],
        [MusicFontSymbol.MetNote32ndUp, '32nd'],
        [MusicFontSymbol.MetAugmentationDot, '.']
    ]);

    async function renderSvg(xml: string, layoutMode: LayoutMode): Promise<string> {
        await VisualTestHelper.prepareAlphaSkia();
        const settings = new Settings();
        VisualTestHelper.prepareSettingsForTest(settings);
        settings.core.engine = 'svg';
        settings.display.layoutMode = layoutMode;
        const score = load(xml, settings);
        const renderer = new ScoreRenderer(settings);
        renderer.width = 1200;
        let svg = '';
        const errors: Error[] = [];
        renderer.error.on(e => errors.push(e));
        renderer.partialRenderFinished.on(r => {
            svg += r.renderResult as string;
        });
        renderer.renderScore(score, [0]);
        renderer.destroy();
        expect(errors).toEqual([]);
        return svg;
    }

    /** Everything a tempo mark is made of, in the order it is drawn: note, dots and text, e.g. "half . = 60". */
    async function marksOf(xml: string, layoutMode: LayoutMode): Promise<string> {
        const svg = await renderSvg(xml, layoutMode);
        const drawn: string[] = [];
        for (const match of svg.matchAll(/<text[^>]*>(?:&#(\d+);| = ([^<]*))<\/text>/g)) {
            const name = match[1] ? noteNames.get(Number.parseInt(match[1], 10) as MusicFontSymbol) : `= ${match[2]}`;
            if (name) {
                drawn.push(name);
            }
        }
        return drawn.join(' ');
    }

    async function expectMarks(xml: string, tempos: string[], drawn: string) {
        expect(temposOf(xml)).toEqual(tempos);
        for (const layoutMode of [LayoutMode.Page, LayoutMode.Horizontal]) {
            expect(await marksOf(xml, layoutMode)).toBe(drawn);
        }
    }

    const half60 = metronome('half', 0, '60');

    // the table of the issue
    for (const row of [
        { name: 'quarter = 96', bar: direction(metronome('quarter', 0, '96')), tempo: 96, drawn: 'quarter = 96' },
        { name: 'half = 60', bar: direction(half60), tempo: 120, drawn: 'half = 60' },
        { name: 'half = 60, sound 120', bar: direction(half60, '120'), tempo: 120, drawn: 'half = 60' },
        {
            name: 'dotted quarter = 60',
            bar: direction(metronome('quarter', 1, '60')),
            tempo: 90,
            drawn: 'quarter . = 60'
        },
        {
            name: 'dotted quarter = 60, sound 90',
            bar: direction(metronome('quarter', 1, '60'), '90'),
            tempo: 90,
            drawn: 'quarter . = 60'
        },
        { name: 'eighth = 120', bar: direction(metronome('eighth', 0, '120')), tempo: 60, drawn: 'eighth = 120' },
        {
            name: 'quarter = c. 96',
            bar: direction(metronome('quarter', 0, ' c. 96 ')),
            tempo: 96,
            drawn: 'quarter = c. 96'
        },
        {
            name: 'quarter = 96–104',
            bar: direction(metronome('quarter', 0, '96–104')),
            tempo: 96,
            drawn: 'quarter = 96–104'
        },
        {
            name: 'quarter = 96, sound 100',
            bar: direction(metronome('quarter', 0, '96'), '100'),
            tempo: 100,
            drawn: 'quarter = 96'
        }
    ]) {
        it(`draws the mark the file prints, once: ${row.name}`, async () => {
            await expectMarks(piece([row.bar + fourQuarters]), [`0:0 ${row.tempo}`], row.drawn);
        });
    }

    for (const row of [
        { name: 'whole = 30', bar: direction(metronome('whole', 0, '30')), tempo: 120, drawn: 'whole = 30' },
        { name: 'dotted half = 40', bar: direction(metronome('half', 1, '40')), tempo: 120, drawn: 'half . = 40' },
        {
            name: 'double dotted quarter = 40',
            bar: direction(metronome('quarter', 2, '40')),
            tempo: 70,
            drawn: 'quarter . . = 40'
        },
        { name: '16th = 240', bar: direction(metronome('16th', 0, '240')), tempo: 60, drawn: '16th = 240' },
        { name: '32nd = 480', bar: direction(metronome('32nd', 0, '480')), tempo: 60, drawn: '32nd = 480' },
        { name: 'half = 60,5', bar: direction(metronome('half', 0, '60,5')), tempo: 121, drawn: 'half = 60,5' },
        { name: 'quarter = 96.0', bar: direction(metronome('quarter', 0, '96.0')), tempo: 96, drawn: 'quarter = 96' }
    ]) {
        it(`draws every note value and its dots: ${row.name}`, async () => {
            await expectMarks(piece([row.bar + fourQuarters]), [`0:0 ${row.tempo}`], row.drawn);
        });
    }

    // the playback tempo in its own direction, at the same place as the mark; 100 cannot come from the mark
    for (const row of [
        { name: 'sound after the mark', parts: [[direction(half60) + direction('', '100') + fourQuarters]] },
        { name: 'sound before the mark', parts: [[direction('', '100') + direction(half60) + fourQuarters]] },
        {
            name: 'both repeated in a second part',
            parts: [[direction(half60, '100') + fourQuarters], [direction(half60, '100') + fourQuarters]]
        },
        {
            name: 'sound in the second part only',
            parts: [[direction(half60) + fourQuarters], [direction('', '100') + fourQuarters]]
        },
        {
            name: 'mark in the second part only',
            parts: [[direction('', '100') + fourQuarters], [direction(half60) + fourQuarters]]
        },
        {
            name: 'mark repeated at the same place',
            parts: [[direction(half60, '100') + direction(metronome('quarter', 0, '120')) + fourQuarters]]
        }
    ]) {
        it(`keeps one mark per position: ${row.name}`, async () => {
            await expectMarks(piece(...row.parts), ['0:0 100'], 'half = 60');
        });
    }

    it('follows the same rules for a later bar and inside a bar', async () => {
        const xml = piece([
            direction('', '80') + fourQuarters,
            direction(half60, '120') +
                quarter +
                quarter +
                direction('', '66') +
                direction(metronome('eighth', 1, 'ca. 88')) +
                quarter +
                quarter,
            direction(metronome('quarter', 0, '96')) + fourQuarters
        ]);
        await expectMarks(
            xml,
            ['0:0 80', '1:0 120', '1:0.5 66', '2:0 96'],
            'quarter = 80 half = 60 eighth . = ca. 88 quarter = 96'
        );
    });

    it('keeps a mark clear of a long one before it in the same bar', async () => {
        const xml = piece([
            direction(metronome('quarter', 0, '96–104')) +
                quarter +
                direction(metronome('half', 0, '60')) +
                quarter +
                quarter +
                quarter
        ]);
        const svg = await renderSvg(xml, LayoutMode.Horizontal);
        const text = /<text x="([\d.]+)"[^>]*> = 96–104<\/text>/.exec(svg)!;
        const note = new RegExp(`translate\\(([\\d.]+) [^>]*><text[^>]*>&#${MusicFontSymbol.MetNoteHalfUp};`).exec(
            svg
        )!;
        const font = new Settings().display.resources.elementFonts.get(NotationElement.EffectMarker)!;
        const width = FontSizes.measureString(' = 96–104', font.families, font.size, font.style, font.weight).width;
        expect(Number.parseFloat(note[1])).toBeGreaterThan(Number.parseFloat(text[1]) + width);
    });

    const tied =
        '<metronome><beat-unit>half</beat-unit><beat-unit-tied><beat-unit>eighth</beat-unit></beat-unit-tied><per-minute>60</per-minute></metronome>';
    const equation = '<metronome><beat-unit>quarter</beat-unit><beat-unit>eighth</beat-unit></metronome>';

    for (const row of [
        { name: 'no number', bar: direction(metronome('quarter', 0, 'Moderato')) },
        { name: 'quarter = eighth', bar: direction(equation) },
        { name: 'a tied beat unit', bar: direction(tied) },
        { name: 'a beat unit without a glyph', bar: direction(metronome('long', 0, '100')) },
        { name: 'words only', bar: direction('') }
    ]) {
        it(`draws no mark: ${row.name}`, async () => {
            await expectMarks(piece([row.bar + fourQuarters]), [], '');
        });

        it(`draws the playback tempo in quarters: ${row.name}, sound 80`, async () => {
            await expectMarks(
                piece([row.bar.replace('</direction>', '<sound tempo="80"/></direction>') + fourQuarters]),
                ['0:0 80'],
                'quarter = 80'
            );
        });
    }
});
