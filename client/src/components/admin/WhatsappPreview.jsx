import { parseWhatsapp } from '../../utils/whatsappFormat';

/* A message as WhatsApp shows it: a sent bubble on the chat background. */
function Parts({ parts }) {
  return parts.map((part, index) => {
    switch (part.type) {
      // eslint-disable-next-line react/no-array-index-key
      case 'bold': return <strong key={index}><Parts parts={part.children} /></strong>;
      // eslint-disable-next-line react/no-array-index-key
      case 'italic': return <em key={index}><Parts parts={part.children} /></em>;
      // eslint-disable-next-line react/no-array-index-key
      case 'strike': return <s key={index}><Parts parts={part.children} /></s>;
      // eslint-disable-next-line react/no-array-index-key
      case 'code': return <code key={index}>{part.text}</code>;
      // eslint-disable-next-line react/no-array-index-key
      case 'mono': return <code key={index} className="waMono">{part.text}</code>;
      // eslint-disable-next-line react/no-array-index-key
      case 'link': return <a key={index} href={part.text} target="_blank" rel="noopener noreferrer">{part.text}</a>;
      default: return part.text;
    }
  });
}

export default function WhatsappPreview({ text, rtl = false, label = 'WhatsApp’ta görünümü' }) {
  return (
    <figure className="waPreview" aria-label={label}>
      <figcaption>{label}</figcaption>
      <div className="waPreviewChat">
        <div className="waPreviewBubble" dir={rtl ? 'rtl' : 'ltr'}>
          {parseWhatsapp(text).map((line, index) => (
            // eslint-disable-next-line react/no-array-index-key
            <div key={index} className={line.quote ? 'waQuote' : undefined}>
              {line.parts.length ? <Parts parts={line.parts} /> : ' '}
            </div>
          ))}
        </div>
      </div>
    </figure>
  );
}
