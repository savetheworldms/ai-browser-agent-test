import type {Task} from './model'

// Small inline illustrations keep the practice pages usable offline.
const motifs:Record<Task,string>={
  form:`<path fill="#fffdf3" d="M92 78Q63 80 46 62q0 17 12 23l-10 1q8 20 44 14m104-33q31-3 42-22 8 15-3 26l10-2q-7 24-44 24"/>
    <g transform="rotate(-7 145 80)">
    <path fill="#ffc354" d="m93 61 48-22 58 16-44 24z"/>
    <path fill="#ff9850" d="M111 51q1-19 9-33l18 11q9-2 17 0l17-12q8 17 7 31 5 24-32 25-35-2-36-22Z"/>
    <path fill="#fff7df" stroke="none" d="M128 57q17-22 34-1l-6 10-23 1z"/>
    <path d="M130 44v4m29-4v4" stroke-width="5"/><path d="m143 49 2 2 2-2zm2 3q-3 6-7 2m7-2q3 6 7 2m-44-6 12 3m-12 5h10m52-4 12-4m-12 8h12" fill="none" stroke-width="2.4"/>
    <path d="m93 60 59 13v59l-59-15z" fill="#ffbb54"/><path d="m152 73 47-18v55l-47 22z" fill="#ee8844"/>
    <path d="m93 60 59 13-16 21-60-15zm59 13 47-18 17 16-47 22z" fill="#ffde88"/>
    <path d="M110 65c-3-10 15-9 16 1l-4 8q-8 7-12-9zm56-1c0-11 21-11 17 0l-3 6q-8 8-14-6Z" fill="#fff1d2"/>
    <path d="m103 98 29 7v14l-29-7z" fill="#fff" stroke-width="2"/><path d="m110 104 12 3m49 5v-12l-4 6m4-6 4 3m9 3V94l-4 6m4-6 4 3" fill="none" stroke-width="2"/>
    </g>`,
  table:`<g transform="rotate(8 142 75)">
    <rect x="94" y="21" width="97" height="111" rx="10" fill="#40bca9"/>
    <rect x="104" y="32" width="77" height="89" rx="4" fill="#fffdf3" stroke-width="2.4"/>
    <path d="M120 32V22q0-5 5-5h7q8-15 17 0h8q5 0 5 5v10z" fill="#ffc751"/>
    <path d="M115 53h55m-55 19h55m-55 19h55m-55 18h55m-32-66v69" stroke="#9692af" stroke-width="2" fill="none"/>
    <path d="M115 46h13m19 0h18m-49 17 4 3 6-7m-10 22 4 3 6-7m-10 22 4 3 6-7" fill="none"/>
    </g>
    <g transform="rotate(-9 186 91)"><rect x="181" y="79" width="16" height="57" rx="7" fill="#ff9850" transform="rotate(-39 189 87)"/>
    <circle cx="176" cy="72" r="31" fill="#a28afb"/><circle cx="176" cy="72" r="23" fill="#ddf8ff" stroke-width="2.1"/>
    <path d="M159 68q2-9 12-12" stroke="white" fill="none" stroke-width="4"/><path d="M163 82h26m-23-8v2m9-10v10m9-16v16" stroke-width="4" fill="none"/></g>`,
  booking:`<g transform="translate(145 73) rotate(47)">
    <path fill="#ff9352" d="M-16 33q-11 22 6 44l4-8 7 17q21-29 15-53z"/>
    <path d="M0 67q-13-19 0-28 15 13 0 28" fill="#ffe986" stroke="none"/>
    <path d="M-22-6Q-55 13-44 54l27-19h34l27 19Q55 13 22-6" fill="#9877ff"/>
    <path d="M-20 33h40l-5 11h-30z" fill="#5f5481"/>
    <path d="M-21 34Q-44-23 0-77q44 54 21 111Z" fill="#fffdf3"/>
    <path d="M0-77q13 13 20 34h-40Q-11-67 0-77Z" fill="#ff9750"/>
    <path d="M18-32Q32 0 16 29" stroke="#ddd3ff" stroke-width="6" fill="none"/>
    <circle cy="-11" r="18" fill="#ffc751"/><circle cy="-11" r="12" stroke-width="2" fill="#88e3ed"/>
    <path d="M-7-13q3-6 7-5" fill="none" stroke="#fff" stroke-width="4"/>
    <path d="M0 13Q-9 21 0 53 9 21 0 13Z" fill="#b39aff"/></g>`
}
export function illustration(task:Task) {
  return `<svg class="art" viewBox="0 0 290 150" fill="none" aria-hidden="true" stroke="#251e39" stroke-width="3.3" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cx="145" cy="135" rx="61" ry="5" fill="#251e39" opacity=".12" stroke="none"/>
    <ellipse cx="145" cy="81" rx="122" ry="26" transform="rotate(-15 145 81)" stroke="#251e39" opacity=".29" stroke-dasharray="4 7" stroke-width="1.6"/>
    <path d="M67 24q0 11 11 12-11 0-11 12-1-12-12-12 11-1 12-12ZM234 98q0 9 9 10-9 0-9 10-1-10-10-10 9-1 10-10Z" fill="#ffcf4c" stroke-width="2.3"/>
    <g stroke-width="2"><circle cx="212" cy="24" r="3" fill="#fff"/><circle cx="77" cy="122" r="3" fill="#fff"/><path d="M31 80h8m-4-4v8m218-22h8m-4-4v8"/></g>
    ${motifs[task]}</svg>`
}
