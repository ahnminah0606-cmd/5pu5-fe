import {useLayoutEffect,useRef,useState} from 'react';
import {formatGroupedNumber,groupedNumberEdit} from '../utils/groupedNumberInput.js';

export default function GroupedNumberInput({value,onChange,placeholder,inputMode='decimal',onKeyDown,step,...props}){
  const input=useRef(null),caret=useRef(null);
  const [,setEdit]=useState(0);
  useLayoutEffect(()=>{
    if(caret.current!==null && document.activeElement===input.current){
      input.current.setSelectionRange(caret.current,caret.current);caret.current=null;
    }
  });
  return <input {...props} ref={input} type="text" step={step} inputMode={inputMode}
    value={formatGroupedNumber(value)} placeholder={formatGroupedNumber(placeholder)}
    onKeyDown={event=>{
      onKeyDown?.(event);
      if(event.defaultPrevented)return;
      if(Number(step)===1 && ['.','Decimal',','].includes(event.key)){event.preventDefault();return;}
      const field=event.currentTarget,start=field.selectionStart;
      if(start!==field.selectionEnd)return;
      if(event.key==='Backspace' && field.value[start-1]===',')field.setSelectionRange(start-1,start-1);
      if(event.key==='Delete' && field.value[start]===',')field.setSelectionRange(start+1,start+1);
    }}
    onChange={event=>{
      const edit=groupedNumberEdit(event.currentTarget.value,event.currentTarget.selectionStart,{integerOnly:Number(step)===1});
      if(!edit)return;
      caret.current=edit.caret;onChange(edit.value);setEdit(count=>count+1);
    }} />;
}
