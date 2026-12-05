
import React from 'react';

const Disclaimer: React.FC = () => {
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

export default Disclaimer;
