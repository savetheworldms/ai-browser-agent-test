import './visit'
const copy=document.getElementById('copy-question') as HTMLButtonElement
const field=document.getElementById('question-text') as HTMLTextAreaElement
const statusLine=document.getElementById('copied')!
if(copy) {
  copy.hidden=false
  copy.onclick=async()=>{
    try {
      await navigator.clipboard.writeText(field.value)
      statusLine.textContent='Copied the question and data link. The answer stays here.'
    } catch {
      ;(document.getElementById('question') as HTMLDetailsElement).open=true
      field.focus()
      field.select()
      statusLine.textContent='Copy the selected text to share this task.'
    }
  }
}
for(const button of document.querySelectorAll<HTMLButtonElement>('.copy-snippet')) {
  const block=button.closest('.snippet')!.querySelector('code')!
  button.hidden=false
  button.onclick=async()=>{
    try {
      await navigator.clipboard.writeText(block.textContent??'')
      button.textContent='Copied'
    } catch {
      getSelection()?.selectAllChildren(block)
      button.textContent='Copy selection'
    }
  }
}
