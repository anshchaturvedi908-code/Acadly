Pod::Spec.new do |s|
  s.name           = 'StudySyncFocusMode'
  s.version        = '1.0.0'
  s.summary        = 'Native Focus Mode Screen Time & UsageStats bridge for StudySync'
  s.description    = 'Provides ManagedSettings / FamilyControls focus shielding on iOS for StudySync.'
  s.homepage       = 'https://studysync.local'
  s.license        = 'MIT'
  s.author         = 'StudySync'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :path => '.' }
  s.source_files   = 'ios/**/*.{h,m,mm,swift}'
  s.swift_version  = '5.0'
  s.dependency 'React-Core'
end
