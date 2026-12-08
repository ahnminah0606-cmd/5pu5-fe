// 화면 문구만 나열하지 않고 선택한 데이터로 무엇을 설명할지 명시한다.
export function selectionQuestion({ text, page, model, currency, sector }) {
  const empty = /선택 범위에 관측값 없음/.test(text);
  const question = empty
    ? '선택한 가격 추이에 관측값이 없는 이유와 확인할 조건을 설명해 주세요.'
    : sector === 'trend' || /관측|가격 추이/.test(text)
      ? '선택한 가격 데이터의 흐름과 계약 유형별 차이를 설명해 주세요.'
      : sector === 'offers'
        ? '선택한 상품들의 단가·GPU 수량·계약 조건을 비교하고 가격 차이를 설명해 주세요.'
        : sector === 'market'
          ? '선택한 시장가격의 중앙값·가격 범위·표본이 의미하는 바를 설명해 주세요.'
          : '아래에서 선택한 GPU 가격 정보를 바탕으로 의미와 확인할 점을 설명해 주세요.';
  return `${question}\n제공된 관측값과 조건을 근거로 답하고, 없는 가격·재고·원인은 추측하지 마세요.\n\n${page} · ${model} · ${currency}\n\n${text}`;
}
