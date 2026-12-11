export function countryHistoryEmptyReason({ providers, status, excludeOutOfStock, selectedTerm }) {
  if (status !== 'success') return '';
  const configurations = (providers || []).flatMap(provider => provider.configurations || []);
  if (!configurations.length) return '';
  if (configurations.every(item => item.billing_type?.toLowerCase() === 'custom')) {
    return '이 국가 판매처는 가격을 공개하지 않아 추이가 없어요.';
  }
  return excludeOutOfStock || selectedTerm !== null ? '‘재고 있는 상품만’을 끄거나 약정 기간을 바꿔 보세요.' : '';
}
