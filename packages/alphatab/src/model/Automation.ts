import { Duration } from '@coderline/alphatab/model/Duration';

/**
 * This public enumeration lists all types of automations.
 * @public
 */
export enum AutomationType {
    /**
     * Tempo change.
     */
    Tempo = 0,
    /**
     * Colume change.
     */
    Volume = 1,
    /**
     * Instrument change.
     */
    Instrument = 2,
    /**
     * Balance change.
     */
    Balance = 3,
    /**
     * A sync point for synchronizing the internal time axis with an external audio track.
     */
    SyncPoint = 4,
    /**
     * Midi Bank change.
     */
    Bank = 4
}

/**
 * A simple flat sync point for easy persistence separate to the main data model.
 * @record
 * @public
 */
export interface FlatSyncPoint {
    /**
     * Indicates index of the masterbar for which this sync point is valid.
     */
    barIndex: number;
    /**
     * Indicates relative position (0-1) of the sync point in within the masterbar.
     */
    barPosition: number;
    /**
     * Indicates for which repeat occurence this sync point is valid (e.g. 0 on the first time played, 1 on the second time played)
     */
    barOccurence: number;
    /**
     * The audio offset marking the position within the audio track in milliseconds.
     * This information is used to regularly sync (or on seeking) to match a given external audio time axis with the internal time axis.
     */
    millisecondOffset: number;
}

/**
 * Represents the data of a sync point for synchronizing the internal time axis with
 * an external audio file.
 * @cloneable
 * @json
 * @json_strict
 * @public
 */
export class SyncPointData {
    /**
     * Indicates for which repeat occurence this sync point is valid (e.g. 0 on the first time played, 1 on the second time played)
     */
    public barOccurence: number = 0;
    /**
     * The audio offset marking the position within the audio track in milliseconds.
     * This information is used to regularly sync (or on seeking) to match a given external audio time axis with the internal time axis.
     */
    public millisecondOffset: number = 0;
}

/**
 * Represents a tempo mark the way it is printed in the source, e.g. "half note = 60" or "quarter note = c. 96".
 * @cloneable
 * @json
 * @json_strict
 * @public
 */
export class PrintedTempo {
    /**
     * The note value the mark counts in (a whole to a 32nd note).
     */
    public beatUnit: Duration = Duration.Quarter;
    /**
     * The number of augmentation dots on the {@link beatUnit}.
     */
    public beatUnitDots: number = 0;
    /**
     * The text after the equals sign.
     */
    public text: string = '';
}

/**
 * Automations are used to change the behaviour of a song.
 * @cloneable
 * @json
 * @json_strict
 * @public
 */
export class Automation {
    /**
     * Gets or sets whether the automation is applied linear.
     */
    public isLinear: boolean = false;

    /**
     * Gets or sets the type of the automation.
     */
    public type: AutomationType = AutomationType.Tempo;

    /**
     * Gets or sets the target value of the automation.
     */
    public value: number = 0;

    /**
     * The sync point data in case of {@link AutomationType.SyncPoint}
     */
    public syncPointValue: SyncPointData | undefined;

    /**
     * Gets or sets the relative position of of the automation.
     */
    public ratioPosition: number = 0;

    /**
     * Gets or sets the additional text of the automation.
     */
    public text: string = '';

    /**
     * Whether this automation should be visible. (not all automation types are shown, 
     * e.g. tempo changes shown in the score while volume changes are not).
     */
    public isVisible: boolean = true;

    /**
     * The tempo mark to show in the score for tempo changes. If missing, the {@link value} is shown.
     * The {@link value} itself is always in quarter notes per minute.
     */
    public printedTempo: PrintedTempo | undefined;

    public static buildTempoAutomation(
        isLinear: boolean,
        ratioPosition: number,
        value: number,
        reference: number,
        isVisible: boolean = true
    ): Automation {
        if (reference < 1 || reference > 5) {
            reference = 2;
        }
        const references: Float32Array = new Float32Array([1, 0.5, 1.0, 1.5, 2.0, 3.0]);
        const automation: Automation = new Automation();
        automation.type = AutomationType.Tempo;
        automation.isLinear = isLinear;
        automation.ratioPosition = ratioPosition;
        automation.value = value * references[reference];
        automation.isVisible = isVisible;
        return automation;
    }

    public static buildInstrumentAutomation(isLinear: boolean, ratioPosition: number, value: number): Automation {
        const automation: Automation = new Automation();
        automation.type = AutomationType.Instrument;
        automation.isLinear = isLinear;
        automation.ratioPosition = ratioPosition;
        automation.value = value;
        return automation;
    }
}
