const text = (value, marks) => ({type:'text',text:String(value || '—').slice(0,500), ...(marks ? {marks} : {})});
const paragraph = (...content) => ({type:'paragraph',content});
const heading = value => ({type:'heading',attrs:{level:3},content:[text(value)]});
const colored = (value,color) => text(value,[{type:'textColor',attrs:{color}}]);
const bullet = value => ({type:'listItem',content:[paragraph(text(value))]});
function description(r, draft) {
  const operations = [...new Set(r.samples.map(s=>s.operation).filter(Boolean))];
  const evidence = r.samples.map(s=>[s.time,s.operation,s.message].filter(Boolean).join(' · '));
  return {type:'doc',version:1,content:[
    paragraph(colored('failure-monitor','#ff8b00'),text('  /  '),colored(r.code,'#de350b')),
    heading('Investigation summary'),
    paragraph(text(draft || 'Repeated failures were reported for this operation. Review the evidence below.')),
    heading('Observed impact'),
    {type:'bulletList',content:[
      bullet('Service: '+r.service), bullet('Environment: '+r.environment),
      bullet('Occurrences: '+r.count), bullet('First seen: '+r.firstSeen), bullet('Last seen: '+r.lastSeen),
      ...operations.map(op=>bullet('Operation: '+op))
    ]},
    heading('Failure evidence'),
    ...(evidence.length ? [{type:'bulletList',content:evidence.map(bullet)}] : [paragraph(text('No individual examples were supplied.'))]),
    heading('Suggested investigation'),
    paragraph(text('Review the affected operations and linked logs. Compare the observed errors before deciding on a root cause.')),
    ...(r.previousIssue ? [paragraph(text('Previous issue: '+r.previousIssue))] : [])
  ]};
}
module.exports = {description};
