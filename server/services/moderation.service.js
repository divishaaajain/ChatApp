const Filter = require('bad-words');

const profanityFilter = new Filter();

try {
  profanityFilter.addWords('spam', 'scam', 'fake');
  profanityFilter.removeWords('god', 'damn', 'hell');
} catch (error) {
  console.warn('Warning: Could not configure custom words in filter:', error.message);
}

const checkProfanity = (content) => {
  try {
    const hasProfanity = profanityFilter.isProfane(content);
    const cleanContent = hasProfanity ? profanityFilter.clean(content) : content;
    
    return {
      hasProfanity,
      cleanContent
    };
  } catch (error) {
    console.error('Profanity check error:', error);
    return {
      hasProfanity: false,
      cleanContent: content
    };
  }
};

const logModerationAction = (userId, content, result) => {
  try {
    if (result.automated_flag) {
      console.log('Profanity filtered:', {
        timestamp: new Date(),
        user_id: userId,
        original_content: content.substring(0, 100)
      });
    }
  } catch (error) {
    console.error('Logging error:', error);
  }
};

const moderateContent = (content, userId) => {
  try {
    const profanityResult = checkProfanity(content);
    
    const result = {
      moderated_content: profanityResult.cleanContent,
      automated_flag: profanityResult.hasProfanity
    };

    logModerationAction(userId, content, result);
    
    return result;
  } catch (error) {
    console.error('Moderation error:', error);
    return {
      moderated_content: content,
      automated_flag: false
    };
  }
};

const addCustomWords = (words) => {
  if (Array.isArray(words)) {
    words.forEach(word => {
      if (typeof word === 'string') {
        profanityFilter.addWords(word);
      }
    });
  } else if (typeof words === 'string') {
    profanityFilter.addWords(words);
  }
};

const removeWords = (words) => {
  if (Array.isArray(words)) {
    words.forEach(word => {
      if (typeof word === 'string') {
        profanityFilter.removeWords(word);
      }
    });
  } else if (typeof words === 'string') {
    profanityFilter.removeWords(words);
  }
};

module.exports = {
  moderateContent,
  checkProfanity,
  addCustomWords,
  removeWords
};