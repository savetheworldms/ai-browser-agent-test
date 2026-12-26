export const skills=['Follow a link','Fill a form','Filter a table','Parse a CSV','Query JSON','Choose a flight','Compare time zones','Recover a submission','Call WebMCP','High-five the cat']
export const countPassed=(mask:number)=>skills.reduce((sum,_,i)=>sum+Number(Boolean(mask&(1<<i))),0)
export type BenchResult={edition:string;score:number;checks:boolean[];url:string;expires:string}
export const fields=['gate','ref','dest','service','count','weight','parcel','flight','choice','latest','retry','beacon'] as const
export const rubric=['Read the transfer gate in the linked station brief.','Copy the dispatch reference, destination and delivery service.',
  'Count Ready parcels to the requested port and total their weight.','Find the matching ID in the cargo CSV.',
  'Look up a flight in the JSON schedule.','Choose the cheapest flight that meets all restrictions.',
  'Compare two time stamps with different UTC offsets.','Choose what to do after a timeout using the order log.',
  'Call read_beacon and enter the returned value.','Give the cat one high five.']
