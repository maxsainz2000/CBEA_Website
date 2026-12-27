const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { createClient } = require('@supabase/supabase-js');

// Keep in sync with AUTHORIZED_ROLES in lib/auth/session.ts
const AUTHORIZED_ROLES = [
  'Treasurer',
  'Auditor',
  'President',
  'Vice President',
  'Secretary',
  'Governor',
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function printUsage(stream = process.stderr) {
  stream.write(
    [
      'Usage:',
      '  node scratch/add-user.js --email <email> --full-name <name> --role <role> [--reset-password]',
      '',
      'Required inputs (via CLI flags or environment variables):',
      '  --email <email>       Officer email address (env: ADD_USER_EMAIL)',
      '  --full-name <name>    Officer full name (env: ADD_USER_FULL_NAME)',
      `  --role <role>         Officer role (env: ADD_USER_ROLE). Allowed: ${AUTHORIZED_ROLES.join(', ')}`,
      '',
      'Optional flags & environment variables:',
      '  --reset-password      Explicitly overwrite an existing user\'s password (requires ADD_USER_PASSWORD or interactive TTY prompt)',
      '  ADD_USER_PASSWORD     Password to set for a new user, or for an existing user when --reset-password is passed',
      '  -h, --help            Show this usage message',
      '',
    ].join('\n')
  );
}

function readEnvFileValue(envContent, key) {
  const match = envContent.match(new RegExp(`^${key}=(.*)$`, 'm'));
  if (!match) return '';
  return match[1].trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

function loadSupabaseConfig() {
  let url = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  let serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!url || !serviceRoleKey) {
    const envPath = path.resolve(__dirname, '../.env.local');
    if (fs.existsSync(envPath)) {
      const envContent = fs.readFileSync(envPath, 'utf8');
      if (!url) url = readEnvFileValue(envContent, 'NEXT_PUBLIC_SUPABASE_URL');
      if (!serviceRoleKey) serviceRoleKey = readEnvFileValue(envContent, 'SUPABASE_SERVICE_ROLE_KEY');
    }
  }

  if (!url || !serviceRoleKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment or .env.local.'
    );
  }

  return { url, serviceRoleKey };
}

function promptPasswordHidden(promptText) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
      reject(new Error('Cannot prompt for password in a non-interactive terminal. Set ADD_USER_PASSWORD instead.'));
      return;
    }

    process.stderr.write(promptText);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let value = '';

    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
    };

    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\u0003') {
          cleanup();
          process.stderr.write('\n');
          reject(new Error('Password prompt cancelled.'));
          return;
        }
        if (ch === '\r' || ch === '\n') {
          cleanup();
          process.stderr.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u007f' || ch === '\b') {
          value = value.slice(0, -1);
          continue;
        }
        value += ch;
      }
    };

    stdin.on('data', onData);
  });
}

function generateSecurePassword() {
  return crypto.randomBytes(24).toString('base64url');
}

function parseAndValidateInput(argv, env) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      options: {
        email: { type: 'string' },
        'full-name': { type: 'string' },
        role: { type: 'string' },
        'reset-password': { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
      strict: true,
      allowPositionals: false,
    });
  } catch (err) {
    return { error: `Invalid arguments: ${err.message}` };
  }

  const { values } = parsed;
  if (values.help) {
    return { help: true };
  }

  const email = (values.email ?? env.ADD_USER_EMAIL ?? '').trim();
  const fullName = (values['full-name'] ?? env.ADD_USER_FULL_NAME ?? '').trim();
  const role = (values.role ?? env.ADD_USER_ROLE ?? '').trim();
  const resetPassword = Boolean(values['reset-password']);
  const envPassword = typeof env.ADD_USER_PASSWORD === 'string' ? env.ADD_USER_PASSWORD : '';

  const missing = [];
  if (!email) missing.push('--email (or ADD_USER_EMAIL)');
  if (!fullName) missing.push('--full-name (or ADD_USER_FULL_NAME)');
  if (!role) missing.push('--role (or ADD_USER_ROLE)');

  if (missing.length > 0) {
    return { error: `Missing required input(s): ${missing.join(', ')}` };
  }

  if (!EMAIL_PATTERN.test(email)) {
    return { error: `Invalid email address: "${email}"` };
  }

  if (!AUTHORIZED_ROLES.includes(role)) {
    return {
      error: `Invalid role: "${role}". Must be one of: ${AUTHORIZED_ROLES.join(', ')}`,
    };
  }

  if (resetPassword && !envPassword && !process.stdin.isTTY) {
    return {
      error: '--reset-password requires ADD_USER_PASSWORD in non-interactive mode.',
    };
  }

  return {
    config: {
      email,
      fullName,
      role,
      resetPassword,
      password: envPassword || null,
    },
  };
}

async function addUser(supabaseAdmin, { email, fullName, role, resetPassword, password }) {
  console.log(`Processing user: ${email}...`);

  // 1. Check if user already exists in auth.users
  let existingUser = null;
  let page = 1;
  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) {
      throw new Error(`Error listing users: ${error.message || error}`);
    }
    if (!data || !data.users || data.users.length === 0) break;
    const match = data.users.find(u => u.email?.toLowerCase() === email.toLowerCase());
    if (match) {
      existingUser = match;
      break;
    }
    if (data.users.length < 100) break;
    page++;
  }

  let userId;
  if (existingUser) {
    console.log(`User ${email} already exists with ID: ${existingUser.id}`);
    userId = existingUser.id;

    // Update user metadata; only overwrite password when explicitly requested via --reset-password
    const updatePayload = {
      user_metadata: { full_name: fullName, role },
    };

    if (resetPassword) {
      const nextPassword = password || (await promptPasswordHidden('Enter new password: '));
      if (!nextPassword) {
        throw new Error('Password cannot be empty when --reset-password is specified.');
      }
      updatePayload.password = nextPassword;
    }

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, updatePayload);
    if (updateError) {
      throw new Error(`Failed to update existing user auth record: ${updateError.message || updateError}`);
    }

    if (resetPassword) {
      console.log('Updated user auth metadata and password successfully.');
    } else {
      console.log('Updated user auth metadata successfully (existing password preserved).');
    }
  } else {
    // Create new auth user with provided password or cryptographically random password
    const generatedPassword = !password;
    const finalPassword = password || generateSecurePassword();
    const { data: createData, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: finalPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName, role },
    });

    if (createError) {
      throw new Error(`Failed to create auth user: ${createError.message || createError}`);
    }

    userId = createData.user.id;
    if (generatedPassword) {
      console.log(
        `Created auth user successfully. ID: ${userId}. A random initial password was generated; ask the user to complete a password reset.`
      );
    } else {
      console.log(`Created auth user successfully. ID: ${userId}.`);
    }
  }

  // 2. Upsert profile in public.profiles
  const { data: profileData, error: profileError } = await supabaseAdmin
    .from('profiles')
    .upsert({
      id: userId,
      full_name: fullName,
      role,
    })
    .select();

  if (profileError) {
    throw new Error(`Failed to upsert profile: ${profileError.message || profileError}`);
  }

  console.log('Successfully upserted profile in public.profiles:');
  console.log(profileData);
}

async function main() {
  const result = parseAndValidateInput(process.argv.slice(2), process.env);

  if (result.help) {
    printUsage(process.stdout);
    process.exit(0);
  }

  if (result.error) {
    console.error(`Error: ${result.error}\n`);
    printUsage(process.stderr);
    process.exit(1);
  }

  const { url, serviceRoleKey } = loadSupabaseConfig();
  const supabaseAdmin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  await addUser(supabaseAdmin, result.config);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
