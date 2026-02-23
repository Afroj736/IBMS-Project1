/**
 * Shared billing calculation utilities - used by Invoice and Quotation
 * Single source of truth for tax (CGST/SGST/IGST) and totals
 */

function calculateGST(taxableValue, gstRate, companyState, supplyState) {
  const halfRate = gstRate / 2;
  const isSameState = companyState && supplyState &&
    companyState.toLowerCase().trim() === supplyState.toLowerCase().trim();

  if (isSameState) {
    const cgst = Math.round((taxableValue * halfRate / 100) * 100) / 100;
    const sgst = Math.round((taxableValue * halfRate / 100) * 100) / 100;
    return { cgst, sgst, igst: 0 };
  }
  const igst = Math.round((taxableValue * gstRate / 100) * 100) / 100;
  return { cgst: 0, sgst: 0, igst };
}

function numberToWords(num) {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];

  function convertLessThanThousand(n) {
    if (n === 0) return '';
    if (n < 10) return ones[n];
    if (n < 20) return teens[n - 10];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
    return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + convertLessThanThousand(n % 100) : '');
  }

  const intPart = Math.floor(num);
  const decPart = Math.round((num - intPart) * 100);
  let result = '';
  if (intPart >= 10000000) result += convertLessThanThousand(Math.floor(intPart / 10000000)) + ' Crore ';
  if (intPart >= 100000 && intPart % 10000000 >= 100000) result += convertLessThanThousand(Math.floor((intPart % 10000000) / 100000)) + ' Lakh ';
  if (intPart >= 1000 && intPart % 100000 >= 1000) result += convertLessThanThousand(Math.floor((intPart % 100000) / 1000)) + ' Thousand ';
  if (intPart % 1000) result += convertLessThanThousand(intPart % 1000);
  result = result.trim() || 'Zero';
  result += ' Rupees';
  if (decPart > 0) result += ' and ' + convertLessThanThousand(decPart) + ' Paise';
  result += ' Only';
  return result;
}

/**
 * Process cart items into line totals with GST. Used by both Invoice and Quotation.
 * @param {Array} items - [{ itemId, quantity, rate, gstRate, hsnCode?, description? }]
 * @param {Object} options - { invoiceType, companyState, placeOfSupply }
 * @returns {Object} { processedItems, subtotal, cgstTotal, sgstTotal, igstTotal, totalBeforeRound, roundOff, totalAmount, amountInWords }
 */
function processItems(items, options) {
  const invoiceType = options.invoiceType || 'Retail';
  const companyState = options.companyState || '';
  const placeOfSupply = options.placeOfSupply || companyState;
  const discountAmount = Math.max(0, parseFloat(options.discountAmount) || 0);

  let subtotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const processedItems = (items || []).map(it => {
    const qty = parseFloat(it.quantity) || 0;
    const rate = parseFloat(it.rate) || 0;
    const taxableValue = Math.round(qty * rate * 100) / 100;
    const gstRate = parseFloat(it.gstRate) || 0;
    const hsnCode = (it.hsnCode || it.hsn_code || '').trim() || null;

    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    if ((invoiceType === 'GST' || invoiceType === 'Retail') && gstRate > 0) {
      const tax = calculateGST(taxableValue, gstRate, companyState, placeOfSupply);
      cgst = tax.cgst;
      sgst = tax.sgst;
      igst = tax.igst;
    }

    const total = taxableValue + cgst + sgst + igst;
    subtotal += taxableValue;
    cgstTotal += cgst;
    sgstTotal += sgst;
    igstTotal += igst;

    return {
      itemId: it.itemId,
      quantity: qty,
      rate,
      taxableValue,
      gstRate,
      hsnCode,
      description: (it.description || '').trim() || null,
      cgstAmount: cgst,
      sgstAmount: sgst,
      igstAmount: igst,
      totalAmount: total
    };
  });

  const totalBeforeRound = subtotal + cgstTotal + sgstTotal + igstTotal - discountAmount;
  const roundOff = Math.round(totalBeforeRound) - totalBeforeRound;
  const totalAmount = Math.round(totalBeforeRound);
  const amountInWords = numberToWords(totalAmount);

  return {
    processedItems,
    subtotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    totalBeforeRound,
    roundOff,
    totalAmount,
    amountInWords,
    discountAmount
  };
}

module.exports = {
  calculateGST,
  numberToWords,
  processItems
};
