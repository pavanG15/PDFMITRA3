import React, { useState } from 'react';
import { Link } from 'react-router-dom';

export const About: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-16">
      <div className="text-center mb-10 sm:mb-16">
        <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white mb-4">
          About <span className="text-blue-600">ID Card in 1 Page - PDF Tool</span>
        </h1>
        <p className="text-slate-500 dark:text-slate-400 max-w-2xl mx-auto text-base sm:text-lg">
          Empowering users with fast, secure, and private document management tools.
        </p>
      </div>

      <div className="grid gap-8 sm:gap-12">
        <section className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 sm:p-8 md:p-12 rounded-3xl shadow-sm">
          <h2 className="text-2xl font-black mb-6 flex items-center gap-3">
            <i className="fas fa-shield-halved text-blue-600"></i> Our Mission
          </h2>
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
            At ID Card in 1 Page - PDF Tool, we believe that your documents are your private property. Our mission is to provide professional-grade PDF tools that work entirely in your browser. This means your files never leave your device, ensuring 100% privacy and security.
          </p>
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
            Whether you need to merge ID cards onto a single A4 page, split, compress, or convert documents, ID Card in 1 Page - PDF Tool offers a seamless and lightning-fast experience without the need for expensive software or risky cloud uploads.
          </p>
        </section>

        <section className="grid md:grid-cols-2 gap-8">
          <div className="bg-blue-50 dark:bg-blue-900/20 p-8 rounded-[2.5rem] border border-blue-100 dark:border-blue-800/30">
            <h3 className="text-xl font-black mb-4 text-blue-900 dark:text-blue-100 uppercase tracking-tight">
              Why Choose Us?
            </h3>
            <ul className="space-y-4 text-slate-600 dark:text-slate-400">
              <li className="flex gap-3 items-start">
                <i className="fas fa-check-circle text-blue-600 mt-1"></i>
                <span><strong>Privacy First:</strong> Local processing means no server uploads.</span>
              </li>
              <li className="flex gap-3 items-start">
                <i className="fas fa-check-circle text-blue-600 mt-1"></i>
                <span><strong>Lightning Fast:</strong> Optimized WebAssembly engines for speed.</span>
              </li>
              <li className="flex gap-3 items-start">
                <i className="fas fa-check-circle text-blue-600 mt-1"></i>
                <span><strong>Free Access:</strong> Professional tools accessible to everyone.</span>
              </li>
            </ul>
          </div>

          <div className="bg-slate-100 dark:bg-slate-800/50 p-8 rounded-[2.5rem] border border-slate-200 dark:border-slate-700/30">
            <h3 className="text-xl font-black mb-4 text-slate-900 dark:text-white uppercase tracking-tight">
              Our Technology
            </h3>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              We leverage modern web technologies like React, Tailwind CSS, and PDF-lib to deliver a high-performance desktop-like experience directly in your web browser. Our "Scan to PDF" feature uses advanced computer vision to detect document edges in real-time.
            </p>
          </div>
        </section>

        <div className="text-center mt-8">
          <Link to="/" className="inline-flex items-center gap-2 bg-blue-600 text-white px-8 py-4 rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-blue-500/20 hover:scale-105 transition-all">
            Explore All Tools <i className="fas fa-arrow-right"></i>
          </Link>
        </div>
      </div>
    </div>
  );
};

export const Contact: React.FC = () => {
  const [formState, setFormState] = useState({ name: '', email: '', message: '' });
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setFormState({ name: '', email: '', message: '' });
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-16">
      <div className="text-center mb-10 sm:mb-16">
        <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white mb-4">
          Contact <span className="text-blue-600">ID Card in 1 Page - PDF Tool</span>
        </h1>
        <p className="text-slate-500 dark:text-slate-400 max-w-2xl mx-auto text-base sm:text-lg">
          We're here to help. Reach out to us with any questions or feedback.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-8 sm:gap-12">
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 sm:p-8 md:p-12 rounded-3xl shadow-sm">
          <h2 className="text-2xl font-black mb-8 flex items-center gap-3">
            <i className="fas fa-envelope text-blue-600"></i> Get in Touch
          </h2>
          
          {submitted ? (
            <div className="bg-green-50 dark:bg-green-900/20 p-8 rounded-[2rem] border border-green-100 dark:border-green-800/30 text-center animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center text-white text-2xl mx-auto mb-4">
                <i className="fas fa-check"></i>
              </div>
              <h3 className="text-xl font-black text-green-900 dark:text-green-100 mb-2">Message Sent!</h3>
              <p className="text-green-700 dark:text-green-300">Thank you for reaching out. We'll get back to you soon.</p>
              <button 
                onClick={() => setSubmitted(false)}
                className="mt-6 text-green-600 dark:text-green-400 font-bold text-sm uppercase tracking-widest hover:underline"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Full Name</label>
                <input 
                  type="text" 
                  required
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl px-5 py-4 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="John Doe"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Email Address</label>
                <input 
                  type="email" 
                  required
                  value={formState.email}
                  onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl px-5 py-4 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="john@example.com"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">Message</label>
                <textarea 
                  rows={4}
                  required
                  value={formState.message}
                  onChange={(e) => setFormState({ ...formState, message: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl px-5 py-4 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="How can we help?"
                ></textarea>
              </div>
              <button 
                type="submit" 
                className="w-full bg-blue-600 text-white py-4 rounded-2xl font-black text-sm uppercase tracking-widest shadow-xl shadow-blue-500/20 hover:bg-blue-500 transition-all cursor-pointer"
              >
                Send Message
              </button>
            </form>
          )}
        </div>

        <div className="space-y-8">
          <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 p-8 rounded-3xl">
            <h3 className="text-lg font-black mb-4">Direct Email</h3>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-4 leading-relaxed">
              Prefer to email us directly? Drop us a line and we'll respond within 24 hours.
            </p>
            <a href="mailto:support@idcardpdf.com" className="text-blue-600 font-bold text-sm hover:underline">
              support@idcardpdf.com
            </a>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 p-8 rounded-3xl">
            <h3 className="text-lg font-black mb-4">FAQ</h3>
            <div className="space-y-4 text-sm">
              <div>
                <h4 className="font-bold text-slate-800 dark:text-slate-200">Are my files stored on your servers?</h4>
                <p className="text-slate-500 dark:text-slate-400 mt-1">No, never. All document operations happen locally inside your browser.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800 dark:text-slate-200">Is this service really free?</h4>
                <p className="text-slate-500 dark:text-slate-400 mt-1">Yes, our primary tools are free with optional lifetime ad-free upgrades.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const Legal: React.FC = () => {
  const [tab, setTab] = useState<'privacy' | 'terms'>('privacy');

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-16">
      <div className="flex flex-wrap gap-2 sm:gap-4 mb-8 sm:mb-12 bg-slate-100 dark:bg-slate-900 p-1.5 sm:p-2 rounded-2xl w-full sm:w-fit mx-auto justify-center">
        <button 
          onClick={() => setTab('privacy')}
          className={`flex-1 sm:flex-initial px-4 sm:px-8 py-2.5 sm:py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${tab === 'privacy' ? 'bg-white dark:bg-slate-800 text-blue-600 shadow-sm' : 'text-slate-500'}`}
        >
          Privacy Policy
        </button>
        <button 
          onClick={() => setTab('terms')}
          className={`flex-1 sm:flex-initial px-4 sm:px-8 py-2.5 sm:py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${tab === 'terms' ? 'bg-white dark:bg-slate-800 text-blue-600 shadow-sm' : 'text-slate-500'}`}
        >
          Terms of Service
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-8 md:p-12 rounded-[3rem] shadow-sm prose prose-slate dark:prose-invert max-w-none">
        {tab === 'privacy' ? (
          <div>
            <h1 className="text-3xl font-black mb-6">Privacy Policy</h1>
            <p className="text-slate-500 dark:text-slate-400">Last Updated: February 13, 2026</p>
            <h2 className="text-xl font-bold mt-8 mb-4">1. Local Processing Guarantee</h2>
            <p>ID Card in 1 Page - PDF Tool is built on a "Privacy-First" architecture. All PDF manipulations, conversions, and scanning processes happen exclusively within your device's browser memory (Client-Side). We do not upload your documents to any server.</p>
            <h2 className="text-xl font-bold mt-8 mb-4">2. Data Collection</h2>
            <p>We do not collect personal identification information. We may use basic analytics to track tool usage patterns to improve performance, but this data is anonymized.</p>
            <h2 className="text-xl font-bold mt-8 mb-4">3. Camera Access</h2>
            <p>Our "Scan to PDF" tool requires camera access. This stream is processed locally via WebAssembly and OpenCV. No images from your camera are ever stored or transmitted by our software.</p>
            <h2 className="text-xl font-bold mt-8 mb-4">4. Cookies and Advertising</h2>
            <p>We use cookies to improve your experience and show relevant advertisements. Google, as a third-party vendor, uses cookies to serve ads on our site. Google's use of advertising cookies enables it and its partners to serve ads to our users based on their visit to our sites and/or other sites on the Internet.</p>
            <p>Users may opt out of personalized advertising by visiting <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Google Ad Settings</a>.</p>
          </div>
        ) : (
          <div>
            <h1 className="text-3xl font-black mb-6">Terms of Service</h1>
            <p className="text-slate-500 dark:text-slate-400">Last Updated: February 13, 2026</p>
            <h2 className="text-xl font-bold mt-8 mb-4">1. Usage Agreement</h2>
            <p>By using ID Card in 1 Page - PDF Tool, you agree to these terms. This suite is provided "as-is" for document management purposes.</p>
            <h2 className="text-xl font-bold mt-8 mb-4">2. Limitation of Liability</h2>
            <p>While we strive for 100% accuracy, ID Card in 1 Page - PDF Tool is not responsible for any data loss or document corruption that may occur during browser-based processing. Always keep backups of your original files.</p>
            <h2 className="text-xl font-bold mt-8 mb-4">3. Prohibited Use</h2>
            <p>You may not use this tool to process illegal or malicious content. The software is for personal and professional legal document management.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export const Disclaimer: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-16">
      <div className="text-center mb-10 sm:mb-16">
        <h1 className="text-3xl md:text-5xl font-black tracking-tight text-slate-900 dark:text-white mb-4">
          Disclaimer <span className="text-blue-600">ID Card in 1 Page - PDF Tool</span>
        </h1>
        <p className="text-slate-500 dark:text-slate-400 max-w-2xl mx-auto text-base sm:text-lg">
          Important information regarding the use of our document processing tools.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 sm:p-8 md:p-12 rounded-3xl shadow-sm prose prose-slate dark:prose-invert max-w-none">
        <h2 className="text-2xl font-black mb-6">1. General Information</h2>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
          The information provided by ID Card in 1 Page - PDF Tool ("we," "us," or "our") is for general informational purposes only. All information on the application is provided in good faith, however we make no representation or warranty of any kind, express or implied, regarding the accuracy, adequacy, validity, reliability, availability, or completeness of any information.
        </p>

        <h2 className="text-2xl font-black mb-6">2. Professional Disclaimer</h2>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
          The application cannot and does not contain legal or professional document advice. The document processing information is provided for general informational and educational purposes only and is not a substitute for professional advice. Accordingly, before taking any actions based upon such information, we encourage you to consult with the appropriate professionals. We do not provide any kind of legal or professional document advice. THE USE OR RELIANCE OF ANY INFORMATION CONTAINED ON THE APPLICATION IS SOLELY AT YOUR OWN RISK.
        </p>

        <h2 className="text-2xl font-black mb-6">3. External Links Disclaimer</h2>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
          The application may contain links to other websites or content belonging to or originating from third parties or links to websites and features in banners or other advertising. Such external links are not investigated, monitored, or checked for accuracy, adequacy, validity, reliability, availability, or completeness by us.
        </p>

        <h2 className="text-2xl font-black mb-6">4. Errors and Omissions Disclaimer</h2>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
          While we have made every attempt to ensure that the information contained has been obtained from reliable sources, ID Card in 1 Page - PDF Tool is not responsible for any errors or omissions, or for the results obtained from the use of this information. All information is provided "as is", with no guarantee of completeness, accuracy, timeliness or of the results obtained from the use of this information.
        </p>

        <h2 className="text-2xl font-black mb-6">5. "Use at Your Own Risk" Disclaimer</h2>
        <p className="text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
          All information is provided "as is", with no guarantee of completeness, accuracy, timeliness or of the results obtained from the use of this information, and without warranty of any kind, express or implied. In no event will ID Card in 1 Page - PDF Tool, its related partnerships or corporations, or the partners, agents or employees thereof be liable to you or anyone else for any decision made or action taken in reliance on the information or for any consequential, special or similar damages.
        </p>

        <div className="bg-blue-50 dark:bg-blue-900/20 p-8 rounded-[2rem] border border-blue-100 dark:border-blue-800/30 mt-12">
          <p className="text-blue-900 dark:text-blue-100 font-bold text-center italic">
            "Your use of the Site and your reliance on any information on the Site is solely at your own risk."
          </p>
        </div>
      </div>
    </div>
  );
};
