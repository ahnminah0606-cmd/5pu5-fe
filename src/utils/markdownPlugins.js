// 2026-12-11 | 채팅 답변 공통 마크다운 설정
// - 물결표 하나($1.75~)는 취소선으로 바꾸지 않는다. 취소선은 ~~두 개~~일 때만.
// - 닫는 ** 앞이 %나 ) 같은 문장부호이고 뒤에 한글이 붙어도(**62.61%**입니다) 굵게 표시한다.
//   기본 마크다운 규칙(CommonMark)은 이 경우를 굵게로 보지 않아 별표가 그대로 보였다.
import remarkGfm from 'remark-gfm';
import remarkCjkFriendly from 'remark-cjk-friendly/parseOnly';

export const markdownRemarkPlugins = [[remarkGfm, { singleTilde: false }], remarkCjkFriendly];
