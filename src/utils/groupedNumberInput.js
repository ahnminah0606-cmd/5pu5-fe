// Keep decimal text intact: never round input or turn an empty field into zero.
export function formatGroupedNumber(value){
  const text=String(value??'');
  if(!/^-?\d*(?:\.\d*)?$/.test(text))return text;
  const [integer,fraction]=text.split('.');
  const grouped=integer.replace(/\B(?=(\d{3})+(?!\d))/g,',');
  return grouped+(fraction===undefined?'':`.${fraction}`);
}
export function groupedNumberEdit(text,selection=text.length,{integerOnly=false}={}){
  const value=text.replace(/,/g,'');
  if(integerOnly && !/^-?\d*$/.test(value))return null;
  if(!/^-?\d*(?:\.\d*)?$/.test(value))return null;
  const logical=text.slice(0,selection).replace(/,/g,'').length;
  const formatted=formatGroupedNumber(value);
  let seen=0,caret=formatted.length;
  if(logical===0)caret=0;
  else for(let index=0;index<formatted.length;index++){
    if(formatted[index]!==',')seen++;
    if(seen===logical){caret=index+1;break;}
  }
  return {value,formatted,caret};
}
