// The one way messages reach Indra: the form service behind the contact form, which emails them.
const ENDPOINT = 'https://formspree.io/f/xeolppkl';

export const sendMessage = async (fields: Record<string, string>) => {
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(fields),
      keepalive: true, // still arrives when the visitor closes the page
    });
    return response.ok;
  } catch {
    return false;
  }
};
