import React from 'react';

interface WhyWereHereSectionProps {
  variant?: 'home' | 'about';
}

export function WhyWereHereSection({ variant = 'home' }: WhyWereHereSectionProps) {
  const imageSrc = '/assets/why-were-here-ruins.jpg';

  const content = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
      <div className="lg:col-span-6">
        <div className="overflow-hidden rounded-2xl border border-[#B69A62]/65 shadow-[0_18px_46px_rgba(22,59,89,0.12)] bg-[#E9E0CE]">
          <img
            src={imageSrc}
            alt="Ancient weathered stone ruins and columns beneath a bright overcast sky"
            className="w-full h-auto block object-cover"
          />
        </div>
      </div>

      <div className="lg:col-span-6 space-y-5">
        <h2 className="font-serif font-medium text-4xl sm:text-[42px] leading-[1.12] text-[#163B59]">
          Why We’re Here
        </h2>
        <div className="space-y-5 font-serif text-[19px] sm:text-[20px] leading-[1.68] text-[#1D352B]">
          <p>
            Every life is a journey—from the shadows into the light. From the moment we are born until
            our final breath, we are on this path. We begin in darkness, hidden in our mother’s womb,
            seeing nothing and knowing nothing, yet we are destined to finish our days in the light of
            understanding.
          </p>
          <p>
            This journey is not without its struggles. It demands courage, resilience, and the
            willingness to rise again after many failures. But we are called to finish victoriously,
            whatever that may mean for each soul. John Bunyan’s Pilgrim’s Progress comes to mind—a
            timeless picture of life’s pilgrimage, marked by trials, pitfalls, joys, and sorrows. Yet
            for those who persevere, the end is glorious. To the victorious is given the crown of life.
          </p>
        </div>
      </div>
    </div>
  );

  if (variant === 'about') {
    return (
      <section className="rounded-3xl bg-[#EFE8C4]/75 border border-[#D8C19B] px-6 sm:px-10 py-10 sm:py-12">
        {content}
      </section>
    );
  }

  return (
    <section className="w-full bg-[#EFE8C4]/75 border-y border-[#B69A62]/45 py-16 sm:py-20">
      <div className="w-full px-6 sm:px-10 lg:px-14 xl:px-20">{content}</div>
    </section>
  );
}
