import test from 'node:test';
import assert from 'node:assert/strict';
import {formatGroupedNumber,groupedNumberEdit} from '../src/utils/groupedNumberInput.js';
test('표시만 묶고 빈칸·0·소수 정밀도·입력 중 소수점을 보존',()=>{
 for(const [raw,display] of [['20000000','20,000,000'],['1440','1,440'],['1234567.2300','1,234,567.2300'],['1000.','1,000.'],['0','0'],['',''],['-1000','-1,000'],['비용이 없으면 0','비용이 없으면 0']])assert.equal(formatGroupedNumber(raw),display);
 assert.equal(formatGroupedNumber('999999999999999.99'),'999,999,999,999,999.99');
});
test('입력·붙여넣기는 쉼표 없는 원본으로 전달하고 커서를 숫자 위치에 유지',()=>{
 assert.deepEqual(groupedNumberEdit('1234',4),{value:'1234',formatted:'1,234',caret:5});
 assert.deepEqual(groupedNumberEdit('20,000,000',10),{value:'20000000',formatted:'20,000,000',caret:10});
 assert.deepEqual(groupedNumberEdit('19,234',2),{value:'19234',formatted:'19,234',caret:2});
 assert.deepEqual(groupedNumberEdit('1,234.00',8),{value:'1234.00',formatted:'1,234.00',caret:8});
 assert.equal(groupedNumberEdit('12abc'),null);assert.equal(groupedNumberEdit('1.2.3'),null);
});


test('정수 칸은 소수 입력·붙여넣기를 거절하고 자르거나 반올림하지 않는다',()=>{
 for(const raw of ['24.5','24.','24.0','.5','2,400.5','2e3'])assert.equal(groupedNumberEdit(raw,raw.length,{integerOnly:true}),null);
 for(const raw of ['24','2,400','0',''])assert.equal(groupedNumberEdit(raw,raw.length,{integerOnly:true}).value,raw.replace(/,/g,''));
 assert.equal(groupedNumberEdit('24.5',4).value,'24.5');
});
