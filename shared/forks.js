// Read by the authoritative camp draft and by lazy client panels, never by
// the landing page. These keys are weapon catalogue IDs, not loadout slots.
import {coreForks} from './core-forks.js'
import {midForks} from './mid-forks.js'
import {specialForks} from './special-forks.js'

const catalogue={...coreForks,...midForks,...specialForks}
const empty=Object.freeze([])
export const branches=gun=>Number.isInteger(gun)&&Object.hasOwn(catalogue,gun)?catalogue[gun]:empty
export const branch=(gun,id)=>branches(gun).find(option=>option.id===id)
