import type { Automation } from '@coderline/alphatab/model/Automation';
import { Duration } from '@coderline/alphatab/model/Duration';
import { MusicFontSymbol } from '@coderline/alphatab/model/MusicFontSymbol';
import { NotationElement } from '@coderline/alphatab/NotationSettings';
import { CanvasHelper, type ICanvas, TextBaseline } from '@coderline/alphatab/platform/ICanvas';
import { EffectGlyph } from '@coderline/alphatab/rendering/glyphs/EffectGlyph';

/**
 * @record
 * @internal
 */
interface TempoAutomationLayout {
    textWidth: number;
    symbol: MusicFontSymbol;
    dots: number;
    symbolWidth: number;
    valueWidth: number;
    textPrefix: string;
    valuePostfix: string;
}

/**
 * This glyph renders tempo annotations for tempo automations
 * where the drawing position is determined more dynamically while rendering.
 * @internal
 */
export class BarTempoGlyph extends EffectGlyph {
    private _tempoAutomations: Automation[];

    private _automationLayouts: TempoAutomationLayout[] = [];
    private _noteShift: number = 0;
    private _noteBottom: number = 0;

    // Bbox cache; invalidated in doLayout and in populateSkyline (post-scaleToWidth).
    private _cachedBoundingBoxLeft: number = 0;
    private _cachedBoundingBoxRight: number = 0;
    private _cachedBoundingBoxLeftValid: boolean = false;
    private _cachedBoundingBoxRightValid: boolean = false;

    public constructor(tempoAutomations: Automation[]) {
        super(0, 0);
        this._tempoAutomations = tempoAutomations;
    }

    public override doLayout(): void {
        this._cachedBoundingBoxLeftValid = false;
        this._cachedBoundingBoxRightValid = false;
        super.doLayout();
        const res = this.renderer.resources;
        const scale = res.engravingSettings.tempoNoteScale;
        const metrics = this.renderer.smuflMetrics;
        // Engraving-settings width (matches the text-less branch in paint), not smufl metric.
        this._noteShift = res.engravingSettings.glyphWidths.get(MusicFontSymbol.MetNoteQuarterUp)! / 2;
        // All marks share one baseline. The quarter note gives the least height, taller notes add to it.
        let height = metrics.glyphHeights.get(MusicFontSymbol.MetNoteQuarterUp)!;
        let noteTop = metrics.glyphTop.get(MusicFontSymbol.MetNoteQuarterUp)!;
        let noteBottom = metrics.glyphBottom.get(MusicFontSymbol.MetNoteQuarterUp)!;
        const dotWidth = metrics.glyphWidths.get(MusicFontSymbol.MetAugmentationDot)! * scale;

        const canvas = this.renderer.scoreRenderer.canvas!;
        canvas.font = res.elementFonts.get(NotationElement.EffectMarker)!;
        this._automationLayouts = [];
        for (const automation of this._tempoAutomations) {
            // Pre-format paint-time strings once; model is immutable per render.
            const textPrefix = automation.text ? `${automation.text} ` : '';
            const printed = automation.printedTempo;
            const valuePostfix = ` = ${printed ? printed.text : automation.value.toString()}`;
            const textWidth = automation.text ? canvas.measureText(textPrefix).width : 0;
            const valueWidth = canvas.measureText(valuePostfix).width;
            const symbol = BarTempoGlyph._getNoteSymbol(printed ? printed.beatUnit : Duration.Quarter);
            const dots = printed ? printed.beatUnitDots : 0;
            const layout: TempoAutomationLayout = {
                textWidth: textWidth,
                symbol: symbol,
                dots: dots,
                // each dot follows a gap of its own width
                symbolWidth: metrics.glyphWidths.get(symbol)! * scale + dots * 2 * dotWidth,
                valueWidth: valueWidth,
                textPrefix: textPrefix,
                valuePostfix: valuePostfix
            };
            this._automationLayouts.push(layout);

            const top = metrics.glyphTop.get(symbol)!;
            if (top > noteTop) {
                height += top - noteTop;
                noteTop = top;
            }
            const bottom = metrics.glyphBottom.get(symbol)!;
            if (bottom < noteBottom) {
                height += noteBottom - bottom;
                noteBottom = bottom;
            }
        }
        this.height = height * scale;
        this._noteBottom = noteBottom * scale;
    }

    private static _getNoteSymbol(beatUnit: Duration): MusicFontSymbol {
        switch (beatUnit) {
            case Duration.Whole:
                return MusicFontSymbol.MetNoteWhole;
            case Duration.Half:
                return MusicFontSymbol.MetNoteHalfUp;
            case Duration.Eighth:
                return MusicFontSymbol.MetNote8thUp;
            case Duration.Sixteenth:
                return MusicFontSymbol.MetNote16thUp;
            case Duration.ThirtySecond:
                return MusicFontSymbol.MetNote32ndUp;
            default:
                return MusicFontSymbol.MetNoteQuarterUp;
        }
    }

    public override getBoundingBoxLeft(): number {
        if (this._cachedBoundingBoxLeftValid) {
            return this._cachedBoundingBoxLeft;
        }
        let min = 0;
        let found = false;
        for (const a of this._tempoAutomations) {
            let startX = this.renderer.getRatioPositionX(a.ratioPosition);
            if (!a.text) {
                startX -= this._noteShift;
            }
            if (!found || startX < min) {
                min = startX;
                found = true;
            }
        }
        const result = found ? min : this.x;
        this._cachedBoundingBoxLeft = result;
        this._cachedBoundingBoxLeftValid = true;
        return result;
    }

    public override getBoundingBoxRight(): number {
        if (this._cachedBoundingBoxRightValid) {
            return this._cachedBoundingBoxRight;
        }
        let max = 0;
        let found = false;
        const offsets = this._getOffsets();
        for (let i = 0; i < this._tempoAutomations.length; i++) {
            const a = this._tempoAutomations[i];
            const layout = this._automationLayouts[i];
            let startX = this.renderer.getRatioPositionX(a.ratioPosition) + offsets[i];
            if (!a.text) {
                startX -= this._noteShift;
            }
            const rightX = startX + layout.textWidth + layout.symbolWidth + layout.valueWidth;
            if (!found || rightX > max) {
                max = rightX;
                found = true;
            }
        }
        const result = found ? max : this.x;
        this._cachedBoundingBoxRight = result;
        this._cachedBoundingBoxRightValid = true;
        return result;
    }

    /**
     * How far each mark moves to the right to stay clear of the printed mark before it in the same bar.
     * Such a mark can be longer than the way to the next tempo change, e.g. "96–104".
     */
    private _getOffsets(): number[] {
        const offsets: number[] = [];
        let previousEnd = 0;
        for (let i = 0; i < this._tempoAutomations.length; i++) {
            const a = this._tempoAutomations[i];
            const layout = this._automationLayouts[i];
            let startX = this.renderer.getRatioPositionX(a.ratioPosition);
            if (!a.text) {
                startX -= this._noteShift;
            }

            let offset = 0;
            if (i > 0 && startX < previousEnd) {
                const previous = this._tempoAutomations[i - 1];
                if (previous.printedTempo && previous.ratioPosition < a.ratioPosition) {
                    offset = previousEnd - startX;
                }
            }
            offsets.push(offset);

            const width = layout.textWidth + layout.symbolWidth + layout.valueWidth;
            previousEnd = startX + offset + width + this.renderer.smuflMetrics.oneStaffSpace;
        }
        return offsets;
    }

    public override populateSkyline(): void {
        // Post-scaleToWidth: invalidate cache so insert reads final extents.
        this._cachedBoundingBoxLeftValid = false;
        this._cachedBoundingBoxRightValid = false;
        this.renderer.insertSkylineFromBbox(this);
    }

    public override paint(cx: number, cy: number, canvas: ICanvas): void {
        const offsets = this._getOffsets();
        for (let i = 0; i < this._tempoAutomations.length; i++) {
            const automation = this._tempoAutomations[i];
            const layout = this._automationLayouts[i];
            let x = cx + this.renderer.getRatioPositionX(automation.ratioPosition) + offsets[i];

            const res = this.renderer.resources;
            canvas.font = res.elementFonts.get(NotationElement.EffectMarker)!;
            const scale = res.engravingSettings.tempoNoteScale;

            const notePosY = cy + this.y + this.height + this._noteBottom;

            const b = canvas.textBaseline;
            canvas.textBaseline = TextBaseline.Alphabetic;
            if (automation.text) {
                canvas.fillText(layout.textPrefix, x, notePosY);
                x += layout.textWidth;
            } else {
                x -= res.engravingSettings.glyphWidths.get(MusicFontSymbol.MetNoteQuarterUp)! / 2;
            }

            CanvasHelper.fillMusicFontSymbolSafe(canvas, x, notePosY, scale, layout.symbol);
            x += this.renderer.smuflMetrics.glyphWidths.get(layout.symbol)! * scale;

            const dotWidth = this.renderer.smuflMetrics.glyphWidths.get(MusicFontSymbol.MetAugmentationDot)! * scale;
            for (let dot = 0; dot < layout.dots; dot++) {
                x += dotWidth;
                CanvasHelper.fillMusicFontSymbolSafe(canvas, x, notePosY, scale, MusicFontSymbol.MetAugmentationDot);
                x += dotWidth;
            }

            canvas.fillText(layout.valuePostfix, x, notePosY);
            canvas.textBaseline = b;

            x += layout.valueWidth;
        }
    }
}
