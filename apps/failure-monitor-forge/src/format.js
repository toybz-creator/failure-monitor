const text = (value, marks) => ({type:'text',text:String(value ?? '—').slice(0,500), ...(marks ? {marks} : {})});
const paragraph = (...content) => ({type:'paragraph',content});
const heading = value => ({type:'heading',attrs:{level:3},content:[text(value)]});
const bold = value => text(value,[{type:'strong'}]);
const colored = (value,color,heavy=false) => text(value,[...(heavy ? [{type:'strong'}] : []),{type:'textColor',attrs:{color}}]);
function description(r,draft) {
  const app = r.appName || process.env.MONITOR_APP_NAME || 'Failure Monitor';
  const code = String(r.code).replace(/_/g,'-');
  const minutes = Math.max(0,Math.round((Date.parse(r.lastSeen)-Date.parse(r.firstSeen))/60000));
  const window = r.threshold?.window || '30m';
  const unit = /^(\d+)m$/.exec(window);
  const period = unit ? unit[1]+' minutes' : window;
  return {type:'doc',version:1,content:[
    paragraph(colored(app.toUpperCase(),'#ff8b00',true),colored(' | ','#ff8b00'),colored(code,'#de350b',true)),
    heading('Investigation summary'),
    paragraph(text('Observed failures: '+r.count)),
    paragraph(text('The '),colored(code,'#de350b',true),text(' task has failed '),bold(r.count),text(' times within the past '),bold(period),text('. Kindly investigate and or fix. See the details below.')),
    paragraph(bold('Service: '),colored(r.service,'#216e4e')),
    paragraph(bold('Environment: '),colored(r.environment,'#c9378c')),
    paragraph(bold('Error ID: '),colored(code,'#de350b',true)),
    paragraph(bold('First Occurrence: '),text(r.firstSeen)),
    paragraph(bold('Last Occurrence: '),text(r.lastSeen)),
    paragraph(bold('Report period: '),text(minutes+' minutes')),
    ...(draft ? [heading('AI summary'),paragraph(text(draft))] : []),
    heading('Failure evidence'),
    ...(r.samples||[]).map(sample=>paragraph(text([sample.operation,sample.message].filter(Boolean).join(' · ')||'No message'))),
    heading('Suggested fix'),
    paragraph(text('Review the affected operations and linked logs. Compare the observed errors before deciding on a root cause and fix.'))
  ]};
}
module.exports = {description};
