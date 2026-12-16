import React from 'react';
import { Link, useParams, Navigate } from 'react-router-dom';
import { BLOG_POSTS } from '../constants';

export const Blog: React.FC = () => {
  return (
    <div className="bg-slate-50 min-h-screen pb-20">
      <section className="bg-white border-b border-slate-200 py-16 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-4xl md:text-5xl font-black text-slate-900 mb-4 tracking-tight">
            Document <span className="text-blue-600 font-extrabold italic">Insights</span>
          </h1>
          <p className="text-lg text-slate-500 max-w-2xl mx-auto font-medium">
            Expert tips, security guides, and productivity hacks for professional document management.
          </p>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 mt-12">
        <div className="grid grid-cols-1 gap-8">
          {BLOG_POSTS.map((post) => (
            <Link 
              to={`/blog/${post.id}`} 
              key={post.id}
              className="group bg-white p-8 md:p-12 rounded-[3rem] border border-slate-200 hover:border-blue-500 transition-all hover:shadow-2xl hover:shadow-blue-500/10 flex flex-col md:flex-row gap-8 items-center"
            >
              <div className="flex-1">
                <div className="flex items-center gap-4 mb-4">
                  <span className="bg-blue-50 text-blue-700 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest">
                    {post.category}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    {post.date}
                  </span>
                </div>
                <h2 className="text-2xl md:text-3xl font-black text-slate-900 mb-4 group-hover:text-blue-600 transition-colors">
                  {post.title}
                </h2>
                <p className="text-slate-500 font-medium text-lg leading-relaxed line-clamp-2">
                  {post.excerpt}
                </p>
              </div>
              <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center text-slate-300 group-hover:bg-blue-600 group-hover:text-white transition-all shadow-inner">
                <i className="fas fa-arrow-right text-xl"></i>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
};

export const BlogPost: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const post = BLOG_POSTS.find(p => p.id === id);

  if (!post) {
    return <Navigate to="/blog" />;
  }

  return (
    <div className="bg-white min-h-screen pb-20">
      <header className="max-w-4xl mx-auto px-4 pt-16 pb-12 text-center">
        <Link to="/blog" className="inline-flex items-center gap-2 text-blue-600 text-xs font-black uppercase tracking-widest mb-10 hover:gap-3 transition-all">
          <i className="fas fa-arrow-left"></i> Back to Insights
        </Link>
        <div className="text-[10px] font-black text-blue-600 uppercase tracking-[0.2em] mb-4">
          {post.category} • {post.date}
        </div>
        <h1 className="text-4xl md:text-6xl font-black text-slate-900 leading-[1.1] tracking-tight mb-8">
          {post.title}
        </h1>
        <div className="w-20 h-1.5 bg-blue-500 mx-auto rounded-full"></div>
      </header>

      <article className="max-w-3xl mx-auto px-6">
        <div 
          className="prose prose-slate prose-lg lg:prose-xl mx-auto 
          prose-headings:font-black prose-headings:text-slate-900 
          prose-p:text-slate-600 prose-p:leading-relaxed 
          prose-strong:text-slate-900 
          prose-blockquote:border-l-4 prose-blockquote:border-blue-500 prose-blockquote:bg-blue-50/50 prose-blockquote:py-4 prose-blockquote:px-8 prose-blockquote:rounded-r-2xl prose-blockquote:font-medium prose-blockquote:text-slate-800
          prose-img:rounded-[2rem] prose-img:shadow-2xl"
          dangerouslySetInnerHTML={{ __html: post.content }}
        />
        
        <div className="mt-20 pt-12 border-t border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center text-white text-xl">
              <i className="fas fa-shield-alt"></i>
            </div>
            <div>
              <div className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-widest">ID Card in 1 Page Editorial</div>
              <div className="text-xs font-medium text-slate-400">Security & Privacy Expert</div>
            </div>
          </div>
          <div className="flex gap-4">
            <button className="w-10 h-10 rounded-full bg-slate-50 text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition-all flex items-center justify-center">
              <i className="fab fa-twitter"></i>
            </button>
            <button className="w-10 h-10 rounded-full bg-slate-50 text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition-all flex items-center justify-center">
              <i className="fab fa-linkedin-in"></i>
            </button>
          </div>
        </div>
      </article>

      <section className="max-w-5xl mx-auto px-4 mt-24">
        <div className="bg-slate-900 rounded-[3rem] p-12 text-center text-white relative overflow-hidden">
          <div className="absolute top-0 right-0 p-12 opacity-10 text-9xl">
            <i className="fas fa-file-pdf"></i>
          </div>
          <h2 className="text-3xl font-black mb-4">Ready to start?</h2>
          <p className="text-slate-400 font-medium mb-10 max-w-xl mx-auto">
            Experience the future of secure, local PDF management today. No uploads, no risks.
          </p>
          <Link to="/" className="bg-blue-500 text-white px-10 py-4 rounded-2xl font-black text-lg shadow-xl shadow-blue-500/20 hover:bg-blue-400 transition-all inline-block">
            Go to Dashboard
          </Link>
        </div>
      </section>
    </div>
  );
};

export default Blog;
