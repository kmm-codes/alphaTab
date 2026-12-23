/**
 * Note heads stand on the line the MusicXML writes them on, PlayMorePiano #1288. Web-only: the C#
 * side is exercised by the PlayMorePiano adapter against the generated API.
 *
 * @target web
 */
import { ScoreLoader } from '@coderline/alphatab/importer/ScoreLoader';
import { LayoutMode } from '@coderline/alphatab/LayoutMode';
import { MusicFontSymbol } from '@coderline/alphatab/model/MusicFontSymbol';
import { ScoreRenderer } from '@coderline/alphatab/rendering/ScoreRenderer';
import { Settings } from '@coderline/alphatab/Settings';
import { VisualTestHelper } from 'test/visualTests/VisualTestHelper';
import { describe, expect, it } from 'vitest';

describe('WrittenSpelling', () => {
    /** One quarter note. `sign` is the accidental the file itself prints, `tie` its tie markers. */
    function quarter(step: string, alter: number, octave: number, sign: string = '', tie: string = ''): string {
        const altered = alter === 0 ? '' : `<alter>${alter}</alter>`;
        const printed = sign ? `<accidental>${sign}</accidental>` : '';
        const ties = tie ? `<tie type="${tie}"/>` : '';
        const tied = tie ? `<notations><tied type="${tie}"/></notations>` : '';
        return `<note><pitch><step>${step}</step>${altered}<octave>${octave}</octave></pitch><duration>1</duration>${ties}<voice>1</voice><type>quarter</type>${printed}${tied}</note>`;
    }

    /** Bars of four quarters in the treble clef. */
    function piece(fifths: number, bars: string[][]): string {
        const attributes =
            `<attributes><divisions>1</divisions><key><fifths>${fifths}</fifths></key>` +
            '<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>';
        return `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">
${bars.map((notes, i) => `<measure number="${i + 1}">${i === 0 ? attributes : ''}${notes.join('')}</measure>`).join('\n')}
  </part>
</score-partwise>`;
    }

    const letters = ['F', 'E', 'D', 'C', 'B', 'A', 'G'];

    /**
     * Engraves the piece. Gives the letter each head stands on (read from its height in the staff, whose top line
     * is F) and the accidentals in drawing order, those of the key signature left out.
     */
    async function engrave(xml: string, keyAccidentals: number = 0): Promise<{ heads: string; accidentals: string }> {
        await VisualTestHelper.prepareAlphaSkia();
        const settings = new Settings();
        VisualTestHelper.prepareSettingsForTest(settings);
        settings.core.engine = 'svg';
        settings.core.includeNoteBounds = true;
        settings.display.layoutMode = LayoutMode.Horizontal;
        const score = ScoreLoader.loadScoreFromBytes(new TextEncoder().encode(xml), settings);
        const renderer = new ScoreRenderer(settings);
        renderer.width = 1200;
        let svg = '';
        const errors: Error[] = [];
        renderer.partialRenderFinished.on(r => {
            svg += r.renderResult as string;
        });
        renderer.partialLayoutFinished.on(r => renderer.renderResult(r.id));
        renderer.error.on(e => errors.push(e));
        renderer.renderScore(score, [0]);
        if (errors.length) {
            throw errors[0];
        }
        const heads: string[] = [];
        for (const system of renderer.boundsLookup!.staffSystems) {
            for (const bar of system.bars.flatMap(b => b.bars)) {
                const { y, h } = bar.visualBounds;
                for (const note of bar.beats.flatMap(b => b.notes ?? [])) {
                    const center = note.noteHeadBounds.y + note.noteHeadBounds.h / 2;
                    heads.push(letters[Math.round((center - y) / (h / 8)) % 7]);
                }
            }
        }
        renderer.destroy();
        const names = new Map<string, string>([
            [`&#${MusicFontSymbol.AccidentalSharp};`, '#'],
            [`&#${MusicFontSymbol.AccidentalFlat};`, 'b'],
            [`&#${MusicFontSymbol.AccidentalNatural};`, 'n'],
            [`&#${MusicFontSymbol.AccidentalDoubleSharp};`, 'x'],
            [`&#${MusicFontSymbol.AccidentalDoubleFlat};`, 'bb']
        ]);
        const drawn = [...svg.matchAll(/&#\d+;/g)].map(m => names.get(m[0]) ?? '').filter(name => name);
        return { heads: heads.join(' '), accidentals: drawn.slice(keyAccidentals).join(' ') };
    }

    it('keeps F sharp in G minor when only its first note in the bar prints the sign', async () => {
        const bar = [quarter('F', 1, 4, 'sharp'), quarter('G', 0, 4), quarter('F', 1, 4), quarter('G', 0, 4)];
        expect(await engrave(piece(-2, [bar]), 2)).toEqual({ heads: 'F G F G', accidentals: '#' });
    });

    it('draws the sign itself when the file does not print any', async () => {
        const bar = [quarter('F', 1, 4), quarter('D', 1, 4), quarter('G', 1, 4), quarter('C', 1, 5)];
        expect(await engrave(piece(-1, [bar]), 1)).toEqual({ heads: 'F D G C', accidentals: '# # # #' });
    });

    it('keeps E flat and B flat in a sharp key', async () => {
        const bar = [quarter('E', -1, 4), quarter('B', -1, 4), quarter('E', -1, 4), quarter('B', -1, 4)];
        expect(await engrave(piece(1, [bar]), 1)).toEqual({ heads: 'E B E B', accidentals: 'b b' });
    });

    it('keeps B natural where the key holds C flat', async () => {
        const bar = [quarter('B', 0, 4), quarter('C', -1, 5), quarter('B', 0, 4), quarter('E', -1, 4)];
        expect(await engrave(piece(-6, [bar]), 6)).toEqual({ heads: 'B C B E', accidentals: 'n' });
    });

    it('keeps double accidentals', async () => {
        const bar = [quarter('F', 2, 4), quarter('G', 1, 4), quarter('F', 2, 4), quarter('B', -2, 4)];
        expect(await engrave(piece(4, [bar]), 4)).toEqual({ heads: 'F G F B', accidentals: 'x bb' });
    });

    it('prints no sign the key already gives and takes a changed one back once', async () => {
        const bar = [quarter('F', 1, 4), quarter('F', 0, 4), quarter('F', 0, 4), quarter('F', 1, 4)];
        expect(await engrave(piece(1, [bar]), 1)).toEqual({ heads: 'F F F F', accidentals: 'n #' });
    });

    it('keeps a note tied over the bar line on its line, without a second sign', async () => {
        const first = [quarter('G', 0, 4), quarter('G', 0, 4), quarter('G', 0, 4), quarter('F', 1, 4, 'sharp', 'start')];
        const second = [quarter('F', 1, 4, '', 'stop'), quarter('G', 0, 4), quarter('G', 0, 4), quarter('G', 0, 4)];
        expect(await engrave(piece(-2, [first, second]), 2)).toEqual({ heads: 'G G G F F G G G', accidentals: '#' });
    });

    it('lets a sign hold across the voices in the order the notes sound', async () => {
        const upper = [quarter('C', 0, 5), quarter('C', 0, 5), quarter('F', 0, 4), quarter('F', 0, 4)];
        const lower = [quarter('F', 1, 4), quarter('D', 0, 4), quarter('D', 0, 4), quarter('D', 0, 4)].map(note =>
            note.replace('<voice>1', '<voice>2')
        );
        const bar = [...upper, '<backup><duration>4</duration></backup>', ...lower];
        expect((await engrave(piece(0, [bar]))).accidentals).toBe('# n');
    });
});
