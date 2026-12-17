const http=require('http');let last={};
http.createServer((q,r)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{const f=Object.fromEntries(new URLSearchParams(b));r.setHeader('Content-Type','application/json');
 if(q.url==='/coupons'){global.coupon=f;return r.end(JSON.stringify({id:'co_1'}));}
 if(q.url==='/checkout/sessions'&&q.method==='POST'){last=f;return r.end(JSON.stringify({id:'cs_test_pf',url:'http://localhost:3999/order?s=cs_test_pf'}));}
 if(q.url.startsWith('/checkout/sessions/cs_test_pf')){const items=[];for(let i=0;f&&last[`line_items[${i}][quantity]`];i++)items.push({description:last[`line_items[${i}][price_data][product_data][name]`],quantity:+last[`line_items[${i}][quantity]`],amount_total:+last[`line_items[${i}][price_data][unit_amount]`]*+last[`line_items[${i}][quantity]`]});
  const sub=items.reduce((n,i)=>n+i.amount_total,0),disc=last['discounts[0][coupon]']?Math.round(sub*.25):0;
  return r.end(JSON.stringify({payment_status:'paid',metadata:{shop:last['metadata[shop]'],items:last['metadata[items]']},amount_total:sub-disc,amount_subtotal:sub,total_details:{amount_discount:disc},customer_details:{email:'buyer@example.co.uk',name:'Jo Buyer'},collected_information:{shipping_details:{name:'Jo Buyer',address:{line1:'1 High St',city:'London',postal_code:'E1 1AA'}}},line_items:{data:items}}));}
 r.statusCode=404;r.end('{}');});}).listen(4997);
