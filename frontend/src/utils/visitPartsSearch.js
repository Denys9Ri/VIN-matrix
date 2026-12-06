export function getPartsVisitId(value) {
  const id = String(value ?? '');
  return /^[1-9][0-9]*$/.test(id) && Number.isSafeInteger(Number(id)) ? id : '';
}

export function visitPartsSearchUrl(value) {
  const id = getPartsVisitId(value);
  return id ? `/search?partsVisit=${id}` : '';
}

export function visitPartsReturnUrl(value) {
  const id = getPartsVisitId(value);
  return id ? `/visits?partsVisit=${id}` : '';
}
